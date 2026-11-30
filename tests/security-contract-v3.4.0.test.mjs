import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sql = await readFile(new URL('../supabase/migrations/20261130_340_secure_calendar_invitations.sql', import.meta.url), 'utf8');

test('exact email verification stays inside one SECURITY DEFINER invite RPC', () => {
  assert.match(sql, /create or replace function public\.cf_invite_calendar_viewer\(p_email text\)[\s\S]*security definer/i);
  assert.match(sql, /select id into v_invitee from auth\.users where lower\(email\) = lower\(v_email::text\) limit 1/i);
  assert.match(sql, /returns jsonb/i);
  assert.match(sql, /'registered', v_invitee is not null/i);
  assert.doesNotMatch(sql, /grant\s+select[\s\S]{0,80}auth\.users\s+to\s+authenticated/i);
});

test('verification is authenticated, rate-limited and not enumerable through its ledger', () => {
  assert.match(sql, /cf_calendar_invite_rate_limits/i);
  assert.match(sql, /v_count > 20/i);
  assert.match(sql, /interval '1 hour'/i);
  assert.match(sql, /revoke all on public\.cf_calendar_invite_rate_limits from public, anon, authenticated/i);
  assert.match(sql, /if auth\.uid\(\) is null then raise exception 'Autenticazione richiesta'/i);
});

test('unregistered and open invitations are persistent and duplicate-safe', () => {
  assert.match(sql, /status in \('unregistered','pending','accepted','rejected','cancelled','expired','revoked'\)/i);
  assert.match(sql, /create unique index if not exists cf_calendar_invites_one_open[\s\S]*where status in \('unregistered','pending'\)/i);
  assert.match(sql, /case when v_invitee is null then 'unregistered' else 'pending' end/i);
  assert.match(sql, /and status in \('unregistered','pending'\)/i);
});

test('recipient identity is bound by UUID with legacy email fallback', () => {
  assert.match(sql, /invitee_user_id uuid references auth\.users\(id\)/i);
  assert.match(sql, /i\.invitee_user_id = auth\.uid\(\)/i);
  assert.match(sql, /invitee_user_id is null and lower\(invitee_email::text\)/i);
  assert.match(sql, /invito non disponibile per questo account/i);
});

test('accept grants access, reject does not, revoke removes active access', () => {
  assert.match(sql, /if p_accept then[\s\S]*insert into public\.cf_calendar_members/i);
  assert.match(sql, /else[\s\S]*set status = 'rejected'/i);
  assert.match(sql, /set status = 'revoked', revoked_at = now\(\)/i);
  assert.match(sql, /set status = 'revoked', responded_at = now\(\)/i);
});

test('direct invitation writes are removed from authenticated clients', () => {
  assert.match(sql, /revoke insert, update, delete on public\.cf_calendar_invitations from authenticated/i);
  assert.match(sql, /grant select on public\.cf_calendar_invitations to authenticated/i);
  assert.match(sql, /grant execute on function public\.cf_invite_calendar_viewer\(text\) to authenticated/i);
  assert.doesNotMatch(sql, /grant execute[^;]+to anon/i);
});
