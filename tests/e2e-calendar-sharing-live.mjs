#!/usr/bin/env node
import assert from 'node:assert/strict';

const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'CF_TEST_OWNER_EMAIL', 'CF_TEST_OWNER_PASSWORD', 'CF_TEST_RECIPIENT_EMAIL', 'CF_TEST_RECIPIENT_PASSWORD'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Variabili mancanti: ${missing.join(', ')}`);
  console.error('Questo test modifica soltanto gli inviti dei due account di test indicati.');
  process.exit(2);
}

const base = process.env.SUPABASE_URL.replace(/\/$/, '');
const anon = process.env.SUPABASE_ANON_KEY;
const ownerEmail = process.env.CF_TEST_OWNER_EMAIL.trim().toLowerCase();
const recipientEmail = process.env.CF_TEST_RECIPIENT_EMAIL.trim().toLowerCase();

async function jsonFetch(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${response.status} ${data?.message || data?.msg || data?.error_description || text}`);
  return data;
}

async function signIn(email, password) {
  const data = await jsonFetch(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  assert.ok(data.access_token, `Accesso non riuscito per ${email}`);
  return data.access_token;
}

function client(token) {
  return async function rpc(name, params = {}) {
    return jsonFetch(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: anon,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(params)
    });
  };
}

function latestForEmail(dashboard, email) {
  return (dashboard.invitations || []).find((item) => item.invitee_email?.toLowerCase() === email);
}

const ownerToken = await signIn(ownerEmail, process.env.CF_TEST_OWNER_PASSWORD);
const recipientToken = await signIn(recipientEmail, process.env.CF_TEST_RECIPIENT_PASSWORD);
const owner = client(ownerToken);
const recipient = client(recipientToken);

console.log('1/9 · Preparazione account e spazio personale');
await owner('cf_ensure_personal_calendar_space');
await recipient('cf_ensure_personal_calendar_space');
await owner('cf_set_calendar_sharing_enabled', { p_enabled: true });

let dashboard = await owner('cf_get_calendar_sharing_dashboard');
for (const invite of (dashboard.invitations || []).filter((item) => item.invitee_email?.toLowerCase() === recipientEmail)) {
  if (['pending', 'unregistered'].includes(invite.status)) {
    await owner('cf_cancel_calendar_invitation', { p_invitation_id: invite.id });
  } else if (invite.status === 'accepted' && invite.member_id) {
    await owner('cf_revoke_calendar_member', { p_member_id: invite.member_id });
  }
}

console.log('2/9 · Email registrata, invito persistente e assenza duplicati');
const first = await owner('cf_invite_calendar_viewer', { p_email: recipientEmail });
assert.equal(first.registered, true);
assert.equal(first.status, 'pending');
const duplicate = await owner('cf_invite_calendar_viewer', { p_email: recipientEmail });
assert.equal(duplicate.invitation_id, first.invitation_id);
assert.equal(duplicate.duplicate, true);

dashboard = await owner('cf_get_calendar_sharing_dashboard');
assert.equal(latestForEmail(dashboard, recipientEmail)?.status, 'pending');

console.log('3/9 · Inbox destinatario e rifiuto');
let incoming = await recipient('cf_list_calendar_invitations');
assert.ok(incoming.some((item) => item.id === first.invitation_id && item.status === 'pending'));
await recipient('cf_respond_calendar_invitation', { p_invitation_id: first.invitation_id, p_accept: false });
dashboard = await owner('cf_get_calendar_sharing_dashboard');
assert.equal(latestForEmail(dashboard, recipientEmail)?.status, 'rejected');
assert.equal((await recipient('cf_list_shared_calendars')).some((item) => item.space_id === dashboard.space.id), false);

console.log('4/9 · Nuovo invito e accettazione');
const second = await owner('cf_invite_calendar_viewer', { p_email: recipientEmail });
assert.equal(second.status, 'pending');
await recipient('cf_respond_calendar_invitation', { p_invitation_id: second.invitation_id, p_accept: true });
dashboard = await owner('cf_get_calendar_sharing_dashboard');
const accepted = latestForEmail(dashboard, recipientEmail);
assert.equal(accepted.status, 'accepted');
assert.ok(accepted.member_id);
assert.ok((await recipient('cf_list_shared_calendars')).some((item) => item.space_id === dashboard.space.id));

console.log('5/9 · Revoca accesso');
await owner('cf_revoke_calendar_member', { p_member_id: accepted.member_id });
dashboard = await owner('cf_get_calendar_sharing_dashboard');
assert.equal(latestForEmail(dashboard, recipientEmail)?.status, 'revoked');
assert.equal((await recipient('cf_list_shared_calendars')).some((item) => item.space_id === dashboard.space.id), false);

console.log('6/9 · Email non registrata');
const unregisteredEmail = `cf-e2e-${Date.now()}@example.invalid`;
const missingInvite = await owner('cf_invite_calendar_viewer', { p_email: unregisteredEmail });
assert.equal(missingInvite.registered, false);
assert.equal(missingInvite.status, 'unregistered');
const missingDuplicate = await owner('cf_invite_calendar_viewer', { p_email: unregisteredEmail });
assert.equal(missingDuplicate.invitation_id, missingInvite.invitation_id);
assert.equal(missingDuplicate.duplicate, true);

console.log('7/9 · Persistenza stato non registrato e annullamento');
dashboard = await owner('cf_get_calendar_sharing_dashboard');
assert.equal(latestForEmail(dashboard, unregisteredEmail)?.status, 'unregistered');
await owner('cf_cancel_calendar_invitation', { p_invitation_id: missingInvite.invitation_id });
dashboard = await owner('cf_get_calendar_sharing_dashboard');
assert.equal(latestForEmail(dashboard, unregisteredEmail)?.status, 'cancelled');

console.log('8/9 · Annullamento invito in attesa');
const cancellable = await owner('cf_invite_calendar_viewer', { p_email: recipientEmail });
assert.equal(cancellable.status, 'pending');
await owner('cf_cancel_calendar_invitation', { p_invitation_id: cancellable.invitation_id });
dashboard = await owner('cf_get_calendar_sharing_dashboard');
assert.equal(latestForEmail(dashboard, recipientEmail)?.status, 'cancelled');

console.log('9/9 · Verifica finale completata');
console.log(JSON.stringify({
  registeredEmail: 'ok', unregisteredEmail: 'ok', persistence: 'ok', accepted: 'ok',
  rejected: 'ok', cancelled: 'ok', revoked: 'ok', duplicateProtection: 'ok'
}, null, 2));
