import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CalendarSharingService } from '../src/calendar-sharing.v3.0.5.mjs';
import { invitationSharedSummary, pendingCalendarInvitations } from '../src/calendar-invitation-inbox.mjs';

class RpcClient {
  constructor(handler) { this.handler = handler; this.calls = []; }
  async rpc(name, params = {}) {
    this.calls.push({ name, params });
    try { return { data: await this.handler(name, params), error: null }; }
    catch (error) { return { data: null, error }; }
  }
}

test('invite uses one exact-email RPC and preserves the minimal backend result', async () => {
  const client = new RpcClient(async (name, params) => {
    assert.equal(name, 'cf_invite_calendar_viewer');
    assert.deepEqual(params, { p_email: 'persona@example.it' });
    return { registered: false, status: 'unregistered', invitation_id: 'invite-1', duplicate: false };
  });
  const service = new CalendarSharingService(client);
  assert.deepEqual(await service.invite(' Persona@Example.IT '), {
    registered: false, status: 'unregistered', invitation_id: 'invite-1', duplicate: false
  });
  assert.equal(client.calls.length, 1);
});

test('legacy UUID-only invite response is normalized to pending', async () => {
  const service = new CalendarSharingService(new RpcClient(async () => 'legacy-uuid'));
  assert.deepEqual(await service.invite('registered@example.it'), {
    registered: true, status: 'pending', invitation_id: 'legacy-uuid', duplicate: false
  });
});

test('inbox exposes only persistent pending invitations', () => {
  const rows = [
    { id: '1', status: 'pending' },
    { id: '2', status: 'accepted' },
    { id: '3', status: 'rejected' },
    null
  ];
  assert.deepEqual(pendingCalendarInvitations(rows).map((row) => row.id), ['1']);
});

test('inbox describes only fields enabled by the owner', () => {
  assert.equal(invitationSharedSummary({ share_work_mode: true, share_times: true }), 'modalità di lavoro, orari');
  assert.equal(invitationSharedSummary({}), 'nessun dettaglio abilitato');
});

test('sender UI maps every persistent invitation state to Italian labels and actions', async () => {
  const source = await readFile(new URL('../src/calendar-sharing-view.v3.0.5.mjs', import.meta.url), 'utf8');
  for (const label of ['Utente non registrato', 'In attesa', 'Attivo', 'Rifiutato', 'Revocato']) {
    assert.match(source, new RegExp(label));
  }
  assert.match(source, /data-cancel-invite/);
  assert.match(source, /data-revoke/);
  assert.match(source, /data-retry-invite/);
  assert.match(source, /Nessun accesso è stato creato/);
});

test('application bootstraps a server-backed inbox after login and refreshes it', async () => {
  const [html, app] = await Promise.all([
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../src/app.js', import.meta.url), 'utf8')
  ]);
  assert.match(html, /id="calendar-invitation-inbox"/);
  assert.match(html, /id="calendar-invitation-notification-enabled"/);
  assert.match(app, /ensureCalendarInvitationInbox\(\)\.catch/);
  assert.match(app, /calendarInvitationInbox\?\.refresh/);
  assert.match(app, /showCalendarInvitationNotification/);
  assert.match(app, /60000/);
});
