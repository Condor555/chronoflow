const esc = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

const SHARED_LABELS = {
  share_work_mode: 'modalità di lavoro',
  share_generic_absence: 'assenza generica',
  share_times: 'orari',
  share_overtime: 'straordinari',
  share_meal_vouchers: 'buoni pasto',
  share_leave_balance: 'ferie residue',
  share_absence_details: 'dettagli assenze',
  share_personal_notes: 'note personali',
  share_children_info: 'informazioni sui figli'
};

export function pendingCalendarInvitations(rows) {
  return (Array.isArray(rows) ? rows : []).filter((row) => row?.status === 'pending');
}

export function invitationSharedSummary(settings = {}) {
  const labels = Object.entries(SHARED_LABELS)
    .filter(([key]) => settings?.[key] === true)
    .map(([, label]) => label);
  return labels.length ? labels.join(', ') : 'nessun dettaglio abilitato';
}

export class CalendarInvitationInbox {
  constructor(root, service, {
    announce = () => {},
    onChanged = () => {},
    onInvitations = () => {}
  } = {}) {
    if (!root) throw new Error('Contenitore inbox inviti non disponibile.');
    this.root = root;
    this.service = service;
    this.announce = announce;
    this.onChanged = onChanged;
    this.onInvitations = onInvitations;
    this.invitations = [];
    this.busy = false;
    this.onClick = this.onClick.bind(this);
  }

  async init() {
    this.root.addEventListener('click', this.onClick);
    await this.refresh();
  }

  destroy() {
    this.root.removeEventListener('click', this.onClick);
    this.root.hidden = true;
    this.root.replaceChildren();
  }

  async refresh() {
    if (this.busy) return this.invitations;
    this.busy = true;
    try {
      this.invitations = pendingCalendarInvitations(await this.service.listIncomingInvitations());
      this.render();
      await this.onInvitations(this.invitations);
      return this.invitations;
    } catch (error) {
      this.root.hidden = false;
      this.root.innerHTML = '<section class="calendar-inbox-card error" role="status"><strong>Inviti calendario non aggiornati</strong><p>Riproveremo automaticamente. Il resto di Chrono Flow continua a funzionare.</p></section>';
      throw error;
    } finally {
      this.busy = false;
    }
  }

  render() {
    this.root.hidden = this.invitations.length === 0;
    if (!this.invitations.length) {
      this.root.replaceChildren();
      return;
    }
    this.root.innerHTML = `<section class="calendar-inbox-card" aria-labelledby="calendar-inbox-title">
      <div class="calendar-inbox-heading">
        <div><p class="eyebrow">INVITI CALENDARIO</p><h2 id="calendar-inbox-title">${this.invitations.length === 1 ? 'Hai un nuovo invito' : `Hai ${this.invitations.length} nuovi inviti`}</h2></div>
        <button class="icon-button ghost" type="button" data-inbox-refresh aria-label="Aggiorna inviti">↻</button>
      </div>
      <div class="calendar-inbox-list">${this.invitations.map((invite) => `
        <article class="calendar-inbox-item" data-invitation-id="${esc(invite.id)}">
          <div class="calendar-inbox-copy">
            <strong>${esc(invite.owner_display_name || 'Utente Chrono Flow')}</strong>
            <small>${esc(invite.owner_email_masked || '')}</small>
            <p>Vuole condividere con te <strong>${esc(invite.calendar_name || 'il suo calendario')}</strong>.</p>
            <p class="calendar-inbox-shared">Informazioni condivise: ${esc(invitationSharedSummary(invite.sharing_settings))}.</p>
          </div>
          <div class="row-actions">
            <button class="button primary" type="button" data-inbox-response="accept" data-id="${esc(invite.id)}">Accetta</button>
            <button class="button secondary" type="button" data-inbox-response="reject" data-id="${esc(invite.id)}">Rifiuta</button>
          </div>
        </article>`).join('')}</div>
    </section>`;
  }

  async onClick(event) {
    const button = event.target.closest('button');
    if (!button || this.busy) return;
    if (button.dataset.inboxRefresh !== undefined) {
      await this.refresh().catch(() => {});
      return;
    }
    if (!button.dataset.inboxResponse) return;
    this.busy = true;
    this.root.setAttribute('aria-busy', 'true');
    try {
      const accept = button.dataset.inboxResponse === 'accept';
      await this.service.respondInvitation(button.dataset.id, accept);
      this.announce(accept ? 'Invito accettato. Il calendario è ora disponibile.' : 'Invito rifiutato. Nessun accesso è stato concesso.');
      this.invitations = pendingCalendarInvitations(await this.service.listIncomingInvitations());
      this.render();
      await this.onInvitations(this.invitations);
      await this.onChanged({ invitationId: button.dataset.id, accepted: accept });
    } catch (error) {
      this.announce(error?.message || 'Non è stato possibile gestire l’invito.', 'error');
    } finally {
      this.busy = false;
      this.root.removeAttribute('aria-busy');
    }
  }
}
