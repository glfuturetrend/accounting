-- GL Accounting — client referrals ("Refer & earn" for clients, "Referrals" for admins).
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
--
-- One row per referred business. co = the client company that referred it.
-- Only admins can add, change or delete. A signed-in client can read only the rows of its own company
-- (gl_can_read), so it can see the status of its referrals and its free months. Signed-out visitors get nothing.

begin;

create table if not exists public.gl_referral (
  id   text primary key,
  co   text not null,
  data jsonb not null default '{}'::jsonb,
  u    bigint
);
alter table public.gl_referral enable row level security;
revoke all on public.gl_referral from anon;
grant select, insert, update, delete on public.gl_referral to authenticated;

drop policy if exists gl_referral_read on public.gl_referral;
create policy gl_referral_read on public.gl_referral for select to authenticated using (gl_is_admin() or gl_can_read(co));
drop policy if exists gl_referral_admin on public.gl_referral;
create policy gl_referral_admin on public.gl_referral for all to authenticated using (gl_is_admin()) with check (gl_is_admin());

commit;

-- Check: should show two rows, gl_referral_admin and gl_referral_read
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'gl_referral';
