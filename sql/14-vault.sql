-- GL Accounting — "Client passwords" (TOP P&C) for admins only.
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
--
-- Every entry is encrypted in the admin's browser (AES-GCM, key from the master passphrase) before it is
-- saved here, so this table holds only scrambled text. Only admins can read or write it; clients, clerks,
-- demo accounts and signed-out visitors get nothing. It is not copied into the change history.

begin;

create table if not exists public.gl_vault (
  id   text primary key,
  co   text not null default '',
  data text not null,
  u    bigint
);
alter table public.gl_vault enable row level security;
revoke all on public.gl_vault from anon;
grant select, insert, update, delete on public.gl_vault to authenticated;

drop policy if exists gl_vault_admin on public.gl_vault;
create policy gl_vault_admin on public.gl_vault for all to authenticated using (gl_is_admin()) with check (gl_is_admin());

commit;

-- Check: should show one row, gl_vault_admin
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'gl_vault';
