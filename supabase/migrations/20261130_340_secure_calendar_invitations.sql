-- Chrono Flow 3.4.0 · inviti calendario persistenti e verifica account sicura
-- Migration additiva da eseguire una volta DOPO 20261126_001_calendar_sharing.sql.
-- Non legge né modifica i dati di lavoro personali e non richiede modifiche a src/config.js.

begin;

create extension if not exists citext;

-- Collega l'invito all'account verificato senza esporre auth.users al client.
alter table public.cf_calendar_invitations
  add column if not exists invitee_user_id uuid references auth.users(id) on delete set null;

alter table public.cf_calendar_invitations
  drop constraint if exists cf_calendar_invitations_status_check;
alter table public.cf_calendar_invitations
  add constraint cf_calendar_invitations_status_check
  check (status in ('unregistered','pending','accepted','rejected','cancelled','expired','revoked'));

-- Recupero compatibile degli inviti storici già associabili a un account.
update public.cf_calendar_invitations i
set invitee_user_id = u.id
from auth.users u
where i.invitee_user_id is null
  and lower(i.invitee_email::text) = lower(u.email);

create index if not exists cf_calendar_invites_user_status_idx
  on public.cf_calendar_invitations(invitee_user_id, status, created_at desc);

drop index if exists public.cf_calendar_invites_one_pending;
create unique index if not exists cf_calendar_invites_one_open
  on public.cf_calendar_invitations(space_id, lower(invitee_email::text))
  where status in ('unregistered','pending');

-- Limite per utente: impedisce di trasformare la verifica puntuale in enumerazione massiva.
create table if not exists public.cf_calendar_invite_rate_limits (
  caller_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count between 0 and 1000),
  updated_at timestamptz not null default now()
);

alter table public.cf_calendar_invite_rate_limits enable row level security;
revoke all on public.cf_calendar_invite_rate_limits from public, anon, authenticated;

create or replace function public.cf_enforce_calendar_invite_rate_limit()
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_count integer;
  v_window timestamptz;
begin
  if v_user is null then raise exception 'Autenticazione richiesta'; end if;

  insert into public.cf_calendar_invite_rate_limits(caller_id, window_started_at, request_count, updated_at)
  values (v_user, now(), 1, now())
  on conflict (caller_id) do update set
    window_started_at = case
      when public.cf_calendar_invite_rate_limits.window_started_at <= now() - interval '1 hour' then now()
      else public.cf_calendar_invite_rate_limits.window_started_at
    end,
    request_count = case
      when public.cf_calendar_invite_rate_limits.window_started_at <= now() - interval '1 hour' then 1
      else public.cf_calendar_invite_rate_limits.request_count + 1
    end,
    updated_at = now()
  returning request_count, window_started_at into v_count, v_window;

  if v_count > 20 then
    raise exception 'Troppe verifiche email. Riprova dopo %.',
      to_char(v_window + interval '1 hour', 'HH24:MI');
  end if;
end $$;

-- Dashboard proprietario: mostra email/persona, stato persistente e member_id necessario alla revoca.
create or replace function public.cf_get_calendar_sharing_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare v_user uuid := auth.uid(); v_space uuid; v_result jsonb;
begin
  if v_user is null then raise exception 'Autenticazione richiesta'; end if;
  v_space := public.cf_ensure_personal_calendar_space();

  select jsonb_build_object(
    'space', to_jsonb(s),
    'settings', to_jsonb(st),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'invitee_email', i.invitee_email::text,
        'invitee_display_name', case when i.invitee_user_id is null then null else public.cf_user_label(i.invitee_user_id) end,
        'registered', i.invitee_user_id is not null,
        'status', i.status,
        'member_id', (select m.id from public.cf_calendar_members m
          where m.invitation_id = i.id and m.status = 'active' limit 1),
        'created_at', i.created_at,
        'expires_at', i.expires_at,
        'responded_at', i.responded_at
      ) order by i.created_at desc)
      from public.cf_calendar_invitations i where i.space_id = v_space
    ), '[]'::jsonb),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'invitation_id', m.invitation_id,
        'display_name', public.cf_user_label(m.user_id),
        'email_masked', public.cf_mask_email(u.email),
        'role', m.role,
        'created_at', m.created_at
      ) order by m.created_at desc)
      from public.cf_calendar_members m
      join auth.users u on u.id = m.user_id
      where m.space_id = v_space and m.status = 'active'
    ), '[]'::jsonb)
  ) into v_result
  from public.cf_calendar_spaces s
  join public.cf_calendar_share_settings st on st.space_id = s.id
  where s.id = v_space and s.owner_id = v_user;

  return v_result;
end $$;

-- Verifica puntuale + creazione invito in un'unica operazione atomica.
-- Il client riceve soltanto stato, id invito e nome visualizzato; mai auth.users o l'id account.
-- DROP è necessario perché PostgreSQL non consente CREATE OR REPLACE quando cambia
-- il tipo restituito (la funzione precedente restituiva uuid). La migration è transazionale.
drop function if exists public.cf_invite_calendar_viewer(text);
create or replace function public.cf_invite_calendar_viewer(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_space uuid;
  v_email citext;
  v_invitee uuid;
  v_invite public.cf_calendar_invitations;
  v_member public.cf_calendar_members;
  v_my_email text;
begin
  if auth.uid() is null then raise exception 'Autenticazione richiesta'; end if;
  perform public.cf_enforce_calendar_invite_rate_limit();

  v_email := lower(trim(coalesce(p_email,'')))::citext;
  if v_email::text !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Email non valida';
  end if;

  select email into v_my_email from auth.users where id = auth.uid();
  if lower(v_my_email) = lower(v_email::text) then raise exception 'Non puoi invitare te stesso'; end if;

  v_space := public.cf_ensure_personal_calendar_space();
  select id into v_invitee from auth.users where lower(email) = lower(v_email::text) limit 1;

  update public.cf_calendar_invitations
  set status = 'expired', responded_at = now()
  where space_id = v_space and status = 'pending' and expires_at <= now();

  if v_invitee is not null then
    select * into v_member from public.cf_calendar_members
    where space_id = v_space and user_id = v_invitee and status = 'active' limit 1;
    if found then
      return jsonb_build_object(
        'registered', true, 'status', 'accepted', 'member_id', v_member.id,
        'display_name', public.cf_user_label(v_invitee), 'duplicate', true
      );
    end if;
  end if;

  select * into v_invite from public.cf_calendar_invitations
  where space_id = v_space
    and lower(invitee_email::text) = lower(v_email::text)
    and status in ('unregistered','pending')
  order by created_at desc limit 1 for update;

  if found then
    if v_invitee is not null and v_invite.status = 'unregistered' then
      update public.cf_calendar_invitations
      set invitee_user_id = v_invitee, status = 'pending', created_at = now(),
          expires_at = now() + interval '30 days', responded_at = null, accepted_by = null
      where id = v_invite.id
      returning * into v_invite;
    end if;
    return jsonb_build_object(
      'registered', v_invitee is not null,
      'status', v_invite.status,
      'invitation_id', v_invite.id,
      'display_name', case when v_invitee is null then null else public.cf_user_label(v_invitee) end,
      'duplicate', true
    );
  end if;

  insert into public.cf_calendar_invitations(
    space_id, inviter_id, invitee_email, invitee_user_id, status
  ) values (
    v_space, auth.uid(), v_email, v_invitee,
    case when v_invitee is null then 'unregistered' else 'pending' end
  ) returning * into v_invite;

  return jsonb_build_object(
    'registered', v_invitee is not null,
    'status', v_invite.status,
    'invitation_id', v_invite.id,
    'display_name', case when v_invitee is null then null else public.cf_user_label(v_invitee) end,
    'duplicate', false
  );
exception when unique_violation then
  select * into v_invite from public.cf_calendar_invitations
  where space_id = v_space and lower(invitee_email::text) = lower(v_email::text)
    and status in ('unregistered','pending')
  order by created_at desc limit 1;
  return jsonb_build_object(
    'registered', v_invite.invitee_user_id is not null,
    'status', v_invite.status,
    'invitation_id', v_invite.id,
    'display_name', case when v_invite.invitee_user_id is null then null else public.cf_user_label(v_invite.invitee_user_id) end,
    'duplicate', true
  );
end $$;

create or replace function public.cf_cancel_calendar_invitation(p_invitation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  update public.cf_calendar_invitations i
  set status = 'cancelled', responded_at = now()
  where i.id = p_invitation_id
    and i.inviter_id = auth.uid()
    and i.status in ('pending','unregistered');
  if not found then raise exception 'Invito non trovato o non annullabile'; end if;
  return true;
end $$;

-- Inbox in-app: mittente e informazioni condivise, visibile solo all'account destinatario.
-- Anche qui cambia la struttura della tabella restituita rispetto alla funzione 3.0.0.
drop function if exists public.cf_list_calendar_invitations();
create or replace function public.cf_list_calendar_invitations()
returns table(
  id uuid, space_id uuid, owner_display_name text, owner_email_masked text,
  calendar_name text, status text, created_at timestamptz, expires_at timestamptz,
  sharing_settings jsonb
)
language sql
security definer
set search_path = public, auth, pg_temp
as $$
  select i.id, i.space_id, public.cf_user_label(s.owner_id), public.cf_mask_email(u.email),
    s.name,
    case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status end,
    i.created_at, i.expires_at,
    jsonb_build_object(
      'share_work_mode', st.share_work_mode,
      'share_generic_absence', st.share_generic_absence,
      'share_times', st.share_times,
      'share_overtime', st.share_overtime,
      'share_meal_vouchers', st.share_meal_vouchers,
      'share_leave_balance', st.share_leave_balance,
      'share_absence_details', st.share_absence_details,
      'share_personal_notes', st.share_personal_notes,
      'share_children_info', st.share_children_info
    )
  from public.cf_calendar_invitations i
  join public.cf_calendar_spaces s on s.id = i.space_id
  join public.cf_calendar_share_settings st on st.space_id = s.id
  join auth.users u on u.id = s.owner_id
  where auth.uid() is not null
    and (
      i.invitee_user_id = auth.uid()
      or (i.invitee_user_id is null and lower(i.invitee_email::text) = lower(coalesce(auth.jwt() ->> 'email','')))
    )
  order by i.created_at desc
$$;

create or replace function public.cf_respond_calendar_invitation(p_invitation_id uuid, p_accept boolean)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare v_invite public.cf_calendar_invitations;
begin
  if auth.uid() is null then raise exception 'Autenticazione richiesta'; end if;

  select * into v_invite from public.cf_calendar_invitations
  where id = p_invitation_id for update;

  if not found or not (
    v_invite.invitee_user_id = auth.uid()
    or (v_invite.invitee_user_id is null
      and lower(v_invite.invitee_email::text) = lower(coalesce(auth.jwt() ->> 'email','')))
  ) then
    raise exception 'Invito non disponibile per questo account';
  end if;
  if v_invite.status <> 'pending' or v_invite.expires_at <= now() then
    raise exception 'Invito scaduto o già gestito';
  end if;

  update public.cf_calendar_invitations
  set invitee_user_id = auth.uid()
  where id = v_invite.id and invitee_user_id is null;

  if p_accept then
    insert into public.cf_calendar_members(space_id, user_id, role, status, invitation_id, revoked_at)
    values (v_invite.space_id, auth.uid(), 'viewer', 'active', v_invite.id, null)
    on conflict (space_id, user_id) do update set
      status = 'active', role = 'viewer', invitation_id = excluded.invitation_id, revoked_at = null;
    update public.cf_calendar_invitations
    set status = 'accepted', accepted_by = auth.uid(), responded_at = now()
    where id = v_invite.id;
  else
    update public.cf_calendar_invitations
    set status = 'rejected', accepted_by = null, responded_at = now()
    where id = v_invite.id;
  end if;
  return true;
end $$;

create or replace function public.cf_revoke_calendar_member(p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare v_invitation uuid;
begin
  update public.cf_calendar_members m
  set status = 'revoked', revoked_at = now()
  where m.id = p_member_id and m.status = 'active'
    and exists (
      select 1 from public.cf_calendar_spaces s
      where s.id = m.space_id and s.owner_id = auth.uid()
    )
  returning m.invitation_id into v_invitation;
  if not found then raise exception 'Accesso non trovato'; end if;

  if v_invitation is not null then
    update public.cf_calendar_invitations
    set status = 'revoked', responded_at = now()
    where id = v_invitation and inviter_id = auth.uid();
  end if;
  return true;
end $$;

-- Policy compatibile: il destinatario viene riconosciuto per UUID, con fallback email solo per inviti legacy.
drop policy if exists cf_invites_parties_select on public.cf_calendar_invitations;
create policy cf_invites_parties_select on public.cf_calendar_invitations for select to authenticated
using (
  inviter_id = auth.uid()
  or invitee_user_id = auth.uid()
  or (invitee_user_id is null and lower(invitee_email::text) = lower(coalesce(auth.jwt() ->> 'email','')))
);

-- Tutte le scritture sugli inviti passano dalle RPC SECURITY DEFINER.
revoke insert, update, delete on public.cf_calendar_invitations from authenticated;
grant select on public.cf_calendar_invitations to authenticated;

revoke all on function public.cf_enforce_calendar_invite_rate_limit() from public, anon, authenticated;
revoke all on function public.cf_get_calendar_sharing_dashboard() from public, anon;
revoke all on function public.cf_invite_calendar_viewer(text) from public, anon;
revoke all on function public.cf_cancel_calendar_invitation(uuid) from public, anon;
revoke all on function public.cf_list_calendar_invitations() from public, anon;
revoke all on function public.cf_respond_calendar_invitation(uuid,boolean) from public, anon;
revoke all on function public.cf_revoke_calendar_member(uuid) from public, anon;

grant execute on function public.cf_get_calendar_sharing_dashboard() to authenticated;
grant execute on function public.cf_invite_calendar_viewer(text) to authenticated;
grant execute on function public.cf_cancel_calendar_invitation(uuid) to authenticated;
grant execute on function public.cf_list_calendar_invitations() to authenticated;
grant execute on function public.cf_respond_calendar_invitation(uuid,boolean) to authenticated;
grant execute on function public.cf_revoke_calendar_member(uuid) to authenticated;

comment on table public.cf_calendar_invite_rate_limits is
  'Server-side throttle for exact calendar invite account checks; never readable by clients.';
comment on function public.cf_invite_calendar_viewer(text) is
  'Atomic exact-email account check and invitation creation. Returns only the minimum invitation result.';

commit;
