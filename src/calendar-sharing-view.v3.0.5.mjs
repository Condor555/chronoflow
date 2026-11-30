import { addDays, enumerateDays, formatDay, formatMonth, monthRange, shiftMonth, toIsoDate, weekRange } from './calendar-date.mjs';
import { DEFAULT_SHARING_SETTINGS, entrySummary, isEmail, MODE_META, minutesToDuration, normalizeEmail } from './calendar-privacy.v3.0.5.mjs';
import { normalizeCalendarRecord, normalizeCalendarRows } from './calendar-record.v3.0.5.mjs';

const SETTING_LABELS = {
  share_work_mode: ['Modalità di lavoro', 'Ufficio, Smart Working e Trasferta.', true],
  share_generic_absence: ['Stato generico di assenza', 'Mostra solo “Assente”, senza causale.', false],
  share_times: ['Orari di ingresso e uscita', 'Informazione personale: disattivata per default.', false],
  share_overtime: ['Straordinari', 'Informazione personale: disattivata per default.', false],
  share_meal_vouchers: ['Buoni pasto', 'Informazione personale: disattivata per default.', false],
  share_leave_balance: ['Ferie residue', 'Informazione personale: disattivata per default.', false],
  share_absence_details: ['Tipologia dettagliata di assenza', 'Può rivelare dati sanitari o familiari.', false],
  share_personal_notes: ['Note personali', 'Potrebbero contenere informazioni riservate.', false],
  share_children_info: ['Informazioni sui figli', 'Dato familiare: condividilo solo se necessario.', false]
};

const INVITATION_STATUS = {
  unregistered: ['Utente non registrato', 'unregistered'],
  pending: ['In attesa', 'pending'],
  accepted: ['Attivo', 'active'],
  rejected: ['Rifiutato', 'rejected'],
  cancelled: ['Annullato', 'cancelled'],
  expired: ['Scaduto', 'expired'],
  revoked: ['Revocato', 'revoked']
};

const esc = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

const cssAttr = (value) => String(value ?? '')
  .replaceAll('\\', '\\\\').replaceAll('"', '\\"');

function monthGrid(year, month) {
  const { start, end } = monthRange(year, month);
  const days = enumerateDays(start, end);
  const leading = (new Date(year, month, 1, 12).getDay() || 7) - 1;
  return [...Array(leading).fill(null), ...days];
}

function personName(calendar) {
  return calendar?.owner_display_name || calendar?.name || calendar?.owner_email_masked || 'Calendario condiviso';
}

function invitationStatus(status) {
  return INVITATION_STATUS[status] || [String(status || 'Sconosciuto'), 'unknown'];
}

function latestInvitationPerEmail(invitations) {
  const seen = new Set();
  return (Array.isArray(invitations) ? invitations : []).filter((invitation) => {
    const key = normalizeEmail(invitation?.invitee_email);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sharedInformation(settings = {}) {
  const labels = Object.entries(SETTING_LABELS)
    .filter(([key]) => settings?.[key] === true)
    .map(([, [label]]) => label);
  return labels.length ? labels.join(', ') : 'Nessuna informazione finché il mittente non abilita i permessi';
}

function modeBadge(value) {
  const entry = normalizeCalendarRecord(value);
  const { mode: modeKey, generic_absence_label, absence_type } = entry;
  const mode = MODE_META[modeKey];
  if (!mode && !generic_absence_label && !absence_type) return '';
  const label = entrySummary(entry);
  const klass = absence_type || generic_absence_label ? 'absence' : (modeKey || 'other');
  return `<span class="day-badge ${esc(klass)}">${mode ? `<span aria-hidden="true">${mode.icon}</span> ` : ''}${esc(label)}</span>`;
}

function details(value) {
  const { clock_in, clock_out, overtime_minutes, meal_voucher, leave_balance_days, personal_notes } = normalizeCalendarRecord(value);
  const rows = [];
  if (clock_in || clock_out) rows.push(`Orario ${clock_in || '—'}–${clock_out || '—'}`);
  if (overtime_minutes !== null) rows.push(`Straordinario ${minutesToDuration(overtime_minutes)}`);
  if (meal_voucher !== null) rows.push(meal_voucher ? 'Buono pasto' : 'Nessun buono');
  if (leave_balance_days !== null) rows.push(`Ferie residue ${leave_balance_days}`);
  if (personal_notes) rows.push(personal_notes);
  return rows.map((row) => `<small>${esc(row)}</small>`).join('');
}

export class CalendarSharingView {
  constructor(root, service, {
    announce = () => {},
    logger = console,
    includeMine = true,
    initialSection = includeMine ? 'mine' : 'shared',
    allowSettings = true,
    embeddedSettings = false,
    onUpdate = () => {}
  } = {}) {
    this.root = root;
    this.service = service;
    this.announce = announce;
    this.logger = logger;
    this.includeMine = includeMine;
    this.allowSettings = allowSettings;
    this.embeddedSettings = embeddedSettings;
    this.onUpdate = onUpdate;
    const now = new Date();
    this.state = {
      section: initialSection, year: now.getFullYear(), month: now.getMonth(), week: toIsoDate(now),
      dashboard: null, incoming: [], calendars: [], selectedSpace: null, compareSpaces: [], entries: new Map(), busy: false, error: null
    };
    this.onClick = this.onClick.bind(this);
    this.onChange = this.onChange.bind(this);
    this.onSubmit = this.onSubmit.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
  }

  async init() {
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('change', this.onChange);
    this.root.addEventListener('input', this.onChange);
    this.root.addEventListener('submit', this.onSubmit);
    this.root.addEventListener('keydown', this.onKeyDown);
    await this.refresh();
  }

  destroy() {
    this.root.removeEventListener('click', this.onClick);
    this.root.removeEventListener('change', this.onChange);
    this.root.removeEventListener('input', this.onChange);
    this.root.removeEventListener('submit', this.onSubmit);
    this.root.removeEventListener('keydown', this.onKeyDown);
  }

  async setSection(section) {
    const allowed = new Set([
      ...(this.includeMine ? ['mine'] : []),
      'shared', 'compare',
      ...(this.allowSettings ? ['settings'] : [])
    ]);
    this.state.section = allowed.has(section) ? section : (this.includeMine ? 'mine' : 'shared');
    this.safeRender();
    await this.loadVisibleEntries();
  }

  async refresh() {
    return this.run(() => this.reloadData());
  }

  async reloadData() {
    await this.service.ensurePersonalSpace();
    const [dashboard, incoming, calendars] = await Promise.all([
      this.service.getDashboard(), this.service.listIncomingInvitations(), this.service.listSharedCalendars()
    ]);
    this.state.dashboard = dashboard && typeof dashboard === 'object' ? dashboard : { space: null };
    this.state.incoming = Array.isArray(incoming) ? incoming.filter(Boolean) : [];
    this.state.calendars = Array.isArray(calendars) ? calendars.filter(Boolean) : [];
    if (!this.state.calendars.some((item) => item?.space_id === this.state.selectedSpace)) {
      this.state.selectedSpace = this.state.calendars[0]?.space_id || null;
    }
    this.onUpdate(this.state);
    this.safeRender();
    await this.loadVisibleEntries();
  }

  reportError(error, source = 'Calendar route') {
    const caught = error instanceof Error ? error : new Error(String(error || 'Operazione non riuscita.'));
    this.logger.error(`[Chrono Flow] ${source}`, caught);
    this.state.error = 'Non è stato possibile caricare il calendario. Puoi riprovare oppure tornare a Oggi.';
    this.announce(this.state.error, 'error');
    return caught;
  }

  focusLocator(element = document.activeElement) {
    if (!element || !this.root.contains(element)) return null;
    if (element.id) return `#${cssAttr(element.id)}`;
    const attributes = [
      'data-section', 'data-action', 'data-invite-response', 'data-id', 'data-revoke',
      'data-cancel-invite', 'data-retry-invite', 'data-email', 'data-month', 'data-week',
      'name', 'value'
    ];
    const selector = attributes
      .filter((name) => element.hasAttribute?.(name))
      .map((name) => `[${name}="${cssAttr(element.getAttribute(name))}"]`)
      .join('');
    return selector || null;
  }

  restoreFocus(locator) {
    if (!locator) return;
    const target = this.root.querySelector(locator)
      || this.root.querySelector('[role="tab"][aria-selected="true"], [data-action="refresh"]');
    target?.focus({ preventScroll: true });
  }

  safeRender() {
    const focusLocator = this.focusLocator();
    try {
      this.render();
      this.restoreFocus(focusLocator);
      return true;
    } catch (error) {
      this.reportError(error, 'Calendar render');
      this.root.innerHTML = `<section class="empty-state" role="alert"><h1>Calendario non disponibile</h1><p>${esc(this.state.error)}</p><button data-action="refresh">Riprova</button></section>`;
      this.restoreFocus(focusLocator);
      return false;
    }
  }

  async run(action) {
    if (this.state.busy) return;
    this.state.busy = true;
    this.state.error = null;
    this.safeRender();
    try { await action(); }
    catch (error) { this.reportError(error); }
    finally { this.state.busy = false; this.safeRender(); }
  }

  async loadVisibleEntries() {
    const spaces = this.activeSpaces();
    if (!spaces.length) { this.safeRender(); return; }
    const range = this.state.section === 'compare'
      ? weekRange(this.state.week)
      : monthRange(this.state.year, this.state.month);
    const settled = await Promise.allSettled(spaces.map(async (spaceId) => {
      const rows = normalizeCalendarRows(await this.service.getSharedCalendar(spaceId, range.start, range.end));
      this.state.entries.set(spaceId, new Map(rows.map((row) => [row.work_date, row])));
    }));
    const rejected = settled.filter((result) => result.status === 'rejected');
    if (rejected.length) {
      rejected.forEach((result) => this.logger.warn('[Chrono Flow] calendario condiviso parziale', result.reason));
      this.state.error = rejected.length === settled.length
        ? 'Non è stato possibile caricare i calendari. Riprova.'
        : 'Alcuni calendari non sono stati aggiornati. Gli altri restano disponibili.';
      this.announce(this.state.error, rejected.length === settled.length ? 'error' : 'status');
    }
    this.safeRender();
  }

  activeSpaces() {
    if (this.state.section === 'mine') return this.state.dashboard?.space?.id ? [this.state.dashboard.space.id] : [];
    if (this.state.section === 'shared') return this.state.selectedSpace ? [this.state.selectedSpace] : [];
    if (this.state.section === 'compare') return this.state.compareSpaces;
    return [];
  }

  render() {
    const s = this.state;
    if (this.embeddedSettings) {
      this.root.innerHTML = `<div class="sharing-settings-embedded" aria-busy="${s.busy}">
        ${s.busy ? '<p class="calendar-status" role="status">Aggiornamento condivisione…</p>' : ''}
        ${s.error ? `<div class="notice-card" role="alert"><strong>Condivisione temporaneamente non disponibile</strong><p>${esc(s.error)}</p></div>` : ''}
        ${this.renderSettings()}
      </div>`;
      return;
    }
    const pendingCount = s.incoming.filter((item) => item.status === 'pending').length;
    this.root.innerHTML = `
      <section class="calendar-shell" aria-busy="${s.busy}">
        <div class="section-heading">
          <div><p class="eyebrow">CALENDARIO</p><h1>Organizza e confronta le giornate</h1></div>
          <button class="icon-button" data-action="refresh" aria-label="Aggiorna calendario">↻</button>
        </div>
        <div class="segmented" role="tablist" aria-label="Sezioni calendario">
          ${this.includeMine ? this.tab('mine', 'Il mio') : ''}${this.tab('shared', `${this.includeMine ? 'Condivisi' : 'Calendario'}${pendingCount ? ` · ${pendingCount}` : ''}`)}${this.tab('compare', 'Confronta')}
        </div>
        ${s.busy ? '<p class="calendar-status" role="status">Caricamento calendario…</p>' : ''}
        ${s.error ? `<div class="notice-card" role="alert"><strong>Calendario temporaneamente non disponibile</strong><p>${esc(s.error)}</p></div>` : ''}
        <div id="sharing-panel" class="calendar-content" role="tabpanel" aria-labelledby="sharing-tab-${esc(s.section)}" tabindex="0">
          ${s.section === 'settings' ? this.renderSettings() : ''}
          ${s.section === 'mine' ? this.renderMonth(s.dashboard?.space?.id, 'Il mio calendario') : ''}
          ${s.section === 'shared' ? this.renderShared() : ''}
          ${s.section === 'compare' ? this.renderCompare() : ''}
        </div>
      </section>`;
  }

  tab(section, label) {
    const active = this.state.section === section;
    return `<button id="sharing-tab-${section}" role="tab" aria-selected="${active}" aria-controls="sharing-panel" tabindex="${active ? '0' : '-1'}" class="segment ${active ? 'active' : ''}" data-section="${section}">${esc(label)}</button>`;
  }

  renderMonth(spaceId, title) {
    const entries = this.state.entries.get(spaceId) || new Map();
    const cells = monthGrid(this.state.year, this.state.month);
    const emptyMessage = !this.state.busy && entries.size === 0
      ? '<div class="empty-state compact"><h2>Nessuna giornata registrata</h2><p>In questo mese non risultano ancora giornate da mostrare.</p></div>'
      : '';
    return `
      <div class="toolbar">
        <button class="icon-button" data-month="-1" aria-label="Mese precedente">‹</button>
        <h2>${esc(title)}<span>${esc(formatMonth(this.state.year, this.state.month))}</span></h2>
        <button class="icon-button" data-month="1" aria-label="Mese successivo">›</button>
      </div>
      ${emptyMessage}
      <div class="weekday-row" aria-hidden="true">${['L','M','M','G','V','S','D'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="month-grid" aria-label="${esc(formatMonth(this.state.year, this.state.month))}">
        ${cells.map((date) => {
          if (!date) return '<div class="day-cell empty" aria-hidden="true"></div>';
          const entry = normalizeCalendarRecord(entries.get(date), date);
          const { mode } = entry;
          const n = Number(date.slice(-2));
          return `<article class="day-cell ${mode || ''}" aria-label="${esc(formatDay(date))}: ${esc(entrySummary(entry))}">
            <strong>${n}</strong>${modeBadge(entry)}${details(entry)}
          </article>`;
        }).join('')}
      </div>`;
  }

  renderShared() {
    const invitations = this.state.incoming.filter((item) => item.status === 'pending');
    const selected = this.state.calendars.find((item) => item.space_id === this.state.selectedSpace);
    return `
      ${invitations.length ? `<section class="notice-card"><h2>Inviti ricevuti</h2>${invitations.map((invite) => `
        <div class="invite-row"><div><strong>${esc(invite.owner_display_name)}</strong><small>${esc(invite.owner_email_masked || '')}</small><small>Calendario: ${esc(invite.calendar_name || 'Il mio calendario')}</small><small>Informazioni condivise: ${esc(sharedInformation(invite.sharing_settings))}</small></div>
        <div class="row-actions"><button data-invite-response="accept" data-id="${esc(invite.id)}">Accetta</button><button class="secondary" data-invite-response="reject" data-id="${esc(invite.id)}">Rifiuta</button></div></div>`).join('')}</section>` : ''}
      ${this.state.calendars.length ? `
        <label class="field"><span>Calendario di</span><select id="shared-person-select">
          ${this.state.calendars.map((item) => `<option value="${esc(item.space_id)}" ${item.space_id === this.state.selectedSpace ? 'selected' : ''}>${esc(personName(item))}</option>`).join('')}
        </select></label>
        ${this.renderMonth(this.state.selectedSpace, personName(selected))}` : `
        <div class="empty-state"><span aria-hidden="true">👥</span><h2>Nessun calendario condiviso</h2><p>Gli inviti accettati appariranno qui. Per consultare un calendario è sempre necessario accedere a Chrono Flow.</p></div>`}`;
  }

  renderCompare() {
    const range = weekRange(this.state.week);
    const people = this.state.calendars;
    const days = enumerateDays(range.start, range.end);
    return `
      <fieldset class="people-picker"><legend>Persone da confrontare</legend>
        ${people.length ? people.map((item) => `<label><input type="checkbox" name="compare-space" value="${esc(item.space_id)}" ${this.state.compareSpaces.includes(item.space_id) ? 'checked' : ''}> <span>${esc(personName(item))}</span></label>`).join('') : '<p>Nessun calendario disponibile.</p>'}
      </fieldset>
      <div class="toolbar week-toolbar"><button class="icon-button" data-week="-7" aria-label="Settimana precedente">‹</button><h2>Settimana<span>${esc(formatDay(range.start))} – ${esc(formatDay(range.end))}</span></h2><button class="icon-button" data-week="7" aria-label="Settimana successiva">›</button></div>
      ${this.state.compareSpaces.length ? `<div class="week-cards">${days.map((date) => `
        <article class="week-card"><h3>${esc(formatDay(date))}</h3><div class="person-list">
          ${this.state.compareSpaces.map((spaceId) => {
            const calendar = people.find((item) => item.space_id === spaceId);
            const entry = this.state.entries.get(spaceId)?.get(date);
            return `<div class="person-row"><strong>${esc(personName(calendar))}</strong><div>${modeBadge(entry) || '<span class="muted">Nessuna informazione</span>'}${details(entry)}</div></div>`;
          }).join('')}
        </div></article>`).join('')}</div>` : `<div class="empty-state compact"><h2>Scegli almeno una persona</h2><p>Puoi confrontare più calendari in una vista settimanale a card.</p></div>`}`;
  }

  renderSettings() {
    const dashboard = this.state.dashboard || {};
    const settings = { ...DEFAULT_SHARING_SETTINGS, ...(dashboard.settings || {}) };
    const members = dashboard.members || [];
    const invitations = latestInvitationPerEmail(dashboard.invitations);
    const enabled = dashboard.space?.is_enabled === true;
    const peopleRows = invitations.map((invite) => {
      const [statusLabel, statusClass] = invitationStatus(invite.status);
      const member = members.find((item) => item.invitation_id === invite.id || item.id === invite.member_id);
      const title = invite.invitee_display_name || invite.invitee_email;
      const email = invite.invitee_email && title !== invite.invitee_email
        ? `<small>${esc(invite.invitee_email)}</small>` : '';
      let actions = '';
      if (invite.status === 'pending') {
        actions = `<button class="secondary" data-cancel-invite="${esc(invite.id)}">Annulla invito</button>`;
      } else if (invite.status === 'unregistered') {
        actions = `<button class="secondary" data-retry-invite data-email="${esc(invite.invitee_email)}">Verifica di nuovo</button><button class="secondary" data-cancel-invite="${esc(invite.id)}">Rimuovi</button>`;
      } else if (invite.status === 'accepted' && (invite.member_id || member?.id)) {
        actions = `<button class="danger secondary" data-revoke="${esc(invite.member_id || member.id)}">Revoca accesso</button>`;
      } else if (['rejected', 'cancelled', 'expired', 'revoked'].includes(invite.status)) {
        actions = `<button class="secondary" data-retry-invite data-email="${esc(invite.invitee_email)}">Invita di nuovo</button>`;
      }
      return `<div class="member-row invitation-status-row"><div><strong>${esc(title)}</strong>${email}<span class="invitation-status ${esc(statusClass)}">${esc(statusLabel)}</span></div><div class="row-actions">${actions}</div></div>`;
    });
    const representedMembers = new Set(invitations.map((invite) => invite.id));
    members.filter((member) => !representedMembers.has(member.invitation_id)).forEach((member) => {
      peopleRows.push(`<div class="member-row invitation-status-row"><div><strong>${esc(member.display_name || member.email_masked)}</strong><small>${esc(member.email_masked || '')}</small><span class="invitation-status active">Attivo</span></div><button class="danger secondary" data-revoke="${esc(member.id)}">Revoca accesso</button></div>`);
    });
    const peopleSection = `<section class="settings-card"><h2>Persone e inviti</h2><p>Email, persona e stato vengono riletti da Supabase a ogni apertura.</p>${peopleRows.length ? peopleRows.join('') : '<p class="muted">Nessun invito o accesso.</p>'}</section>`;
    const activeControls = enabled ? `
      <section class="settings-card"><h2>Invita una persona</h2><p>L’indirizzo deve corrispondere all’account Chrono Flow del destinatario.</p>
        <form id="invite-form" class="inline-form" novalidate><label class="sr-only" for="invite-email">Email</label><input id="invite-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="nome@esempio.it" aria-describedby="invite-email-error" required><button type="submit">Invita</button><p id="invite-email-error" class="form-error inline-form-error" role="alert" hidden></p></form>
        <p class="field-hint">La verifica è puntuale e protetta: Chrono Flow non espone l’elenco degli account.</p>
      </section>
      <form id="privacy-form" class="settings-card"><div class="card-heading"><div><h2>Informazioni condivise</h2><p>Solo la modalità di lavoro è attiva per default.</p></div><button type="submit">Salva</button></div>
        <div class="privacy-list">${Object.entries(SETTING_LABELS).map(([key, [label, hint, recommended]]) => `<label class="switch-row ${!recommended ? 'sensitive' : ''}"><span><strong>${esc(label)}</strong><small>${esc(hint)}</small></span><input type="checkbox" name="${key}" ${settings[key] ? 'checked' : ''}></label>`).join('')}</div>
      </form>
      ` : `
      <section class="settings-card sharing-paused" role="status">
        <h2>Inviti e permessi sospesi</h2>
        <p>Riattiva la condivisione per invitare persone o modificare i permessi. Gli accessi e gli inviti già registrati restano conservati.</p>
        <p class="muted">${members.length} access${members.length === 1 ? 'o' : 'i'} e ${invitations.length} invit${invitations.length === 1 ? 'o' : 'i'} conservati.</p>
      </section>`;
    return `
      <div class="settings-header">${this.embeddedSettings ? '' : '<button class="back-button" data-section="mine">← Calendario</button>'}<p class="eyebrow">PRIVACY</p><h2>Condivisione calendario</h2><p>Accesso in sola lettura. Le informazioni non abilitate non sono restituite dal database.</p></div>
      <section class="settings-card emphasis">
        <label class="switch-row"><span><strong>${enabled ? 'Condivisione attiva' : 'Condivisione non attiva'}</strong><small>${enabled ? 'Disattivandola, tutti gli accessi vengono sospesi immediatamente.' : 'Inviti e permessi sono sospesi; storico e inviti restano conservati.'}</small></span><input type="checkbox" id="sharing-enabled" ${enabled ? 'checked' : ''}></label>
      </section>
      ${activeControls}${peopleSection}`;
  }

  async onKeyDown(event) {
    const tab = event.target.closest?.('[role="tab"][data-section]');
    if (!tab || !this.root.contains(tab) || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...this.root.querySelectorAll('[role="tab"][data-section]')];
    const current = tabs.indexOf(tab);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    const section = tabs[next]?.dataset.section;
    if (!section) return;
    await this.setSection(section);
    this.root.querySelector(`[role="tab"][data-section="${cssAttr(section)}"]`)?.focus({ preventScroll: true });
  }

  async onClick(event) {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.section) { await this.setSection(button.dataset.section); return; }
    if (button.dataset.action === 'refresh') return this.refresh();
    if (button.dataset.month) { const next = shiftMonth(this.state.year, this.state.month, Number(button.dataset.month)); Object.assign(this.state, next); this.safeRender(); return this.loadVisibleEntries(); }
    if (button.dataset.week) { this.state.week = toIsoDate(addDays(this.state.week, Number(button.dataset.week))); this.safeRender(); return this.loadVisibleEntries(); }
    if (button.dataset.inviteResponse) return this.run(async () => { await this.service.respondInvitation(button.dataset.id, button.dataset.inviteResponse === 'accept'); await this.reloadData(); });
    if (button.dataset.revoke) return this.run(async () => { await this.service.revoke(button.dataset.revoke); this.announce('Accesso revocato.'); await this.reloadData(); });
    if (button.dataset.cancelInvite) return this.run(async () => { await this.service.cancelInvitation(button.dataset.cancelInvite); this.announce('Invito annullato.'); await this.reloadData(); });
    if (button.dataset.retryInvite !== undefined) return this.run(async () => {
      const result = await this.service.invite(button.dataset.email);
      this.announce(result.status === 'unregistered' ? 'Utente non registrato. Nessun accesso è stato creato.' : 'Invito salvato. Stato: In attesa.');
      await this.reloadData();
    });
  }

  async onChange(event) {
    if (event.target.id === 'invite-email') {
      const error = this.root.querySelector('#invite-email-error');
      if (error) { error.hidden = true; error.textContent = ''; }
      event.target.removeAttribute('aria-invalid');
      return;
    }
    if (event.target.id === 'shared-person-select') { this.state.selectedSpace = event.target.value; return this.loadVisibleEntries(); }
    if (event.target.id === 'sharing-enabled') return this.run(async () => { await this.service.setEnabled(event.target.checked); this.announce(event.target.checked ? 'Condivisione attivata.' : 'Condivisione sospesa.'); await this.reloadData(); });
    if (event.target.name === 'compare-space') {
      this.state.compareSpaces = [...this.root.querySelectorAll('input[name="compare-space"]:checked')].map((input) => input.value);
      this.safeRender(); return this.loadVisibleEntries();
    }
  }

  async onSubmit(event) {
    if (event.target.id === 'invite-form') {
      event.preventDefault();
      if (this.state.dashboard?.space?.is_enabled !== true) {
        this.announce('Attiva la condivisione prima di inviare un invito.', 'error');
        return;
      }
      const input = event.target.querySelector('#invite-email');
      const email = normalizeEmail(new FormData(event.target).get('email'));
      const error = event.target.querySelector('#invite-email-error');
      if (!isEmail(email)) {
        input?.setAttribute('aria-invalid', 'true');
        if (error) {
          error.textContent = email ? 'Inserisci un indirizzo email valido.' : 'Inserisci l’email dell’account Chrono Flow da invitare.';
          error.hidden = false;
        }
        input?.focus();
        return;
      }
      input?.removeAttribute('aria-invalid');
      if (error) { error.hidden = true; error.textContent = ''; }
      return this.run(async () => {
        const result = await this.service.invite(email);
        if (result.status === 'unregistered') {
          this.announce('Utente non registrato. Nessun accesso è stato creato.', 'error');
        } else if (result.status === 'accepted') {
          this.announce('Questa persona ha già un accesso attivo.');
        } else if (result.duplicate) {
          this.announce('Esiste già un invito in attesa per questa email.');
        } else {
          this.announce('Invito salvato. Stato: In attesa.');
        }
        event.target.reset();
        await this.reloadData();
      });
    }
    if (event.target.id === 'privacy-form') {
      event.preventDefault();
      if (this.state.dashboard?.space?.is_enabled !== true) {
        this.announce('Attiva la condivisione prima di modificare i permessi.', 'error');
        return;
      }
      const form = new FormData(event.target);
      const settings = Object.fromEntries(Object.keys(DEFAULT_SHARING_SETTINGS).map((key) => [key, form.get(key) === 'on']));
      return this.run(async () => { await this.service.updateSettings(settings); this.announce('Preferenze di condivisione salvate.'); await this.reloadData(); });
    }
  }
}
