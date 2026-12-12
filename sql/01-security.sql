-- GL Accounting — who can see and change what (row-level security).
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run.
-- Safe to run more than once. It runs as one transaction: if anything fails, nothing changes.
--
-- BEFORE YOU RUN IT, save a copy of your current rules with this query:
--   select tablename, policyname, cmd, roles, qual, with_check from pg_policies
--   where schemaname in ('public','storage') order by 1,2;
--
-- What it sets up:
--   * admins (table admins)          : see and change everything
--   * company editors (company_access role 'editor') : read and write their companies' records and files
--   * company viewers (any other role): read only
--   * suspended emails               : nothing, until reactivated
--   * signed-out visitors            : nothing (the booking page uses its own functions, unchanged)
-- It REMOVES every existing rule on these tables first, so no older, looser rule is left behind.
--
-- Also check in Supabase → Authentication → Sign In / Providers → Email that "Confirm email" is ON.
-- Without it, someone could register a customer's email before the customer does and see their books.

begin;

-- Stop if the booking functions read data as the visitor: they would break without the old rules.
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname in ('booking_page','booking_busy','book_online') and not p.prosecdef) then
    raise exception 'A booking function is SECURITY INVOKER and may rely on the current rules. Nothing was changed — ask for help before running this.';
  end if;
end $$;

-- ---------- helpers ----------
create or replace function public.gl_email() returns text
  language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.gl_is_admin() returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_email() <> '' and exists (select 1 from admins where lower(email) = gl_email()) $$;

create or replace function public.gl_is_suspended() returns boolean
  language sql stable security definer set search_path = public as
  $$ select exists (select 1 from suspended where lower(email) = gl_email()) $$;

create or replace function public.gl_can_read(c text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_is_admin() or (not gl_is_suspended() and exists
       (select 1 from company_access where lower(email) = gl_email() and company = c)) $$;

create or replace function public.gl_can_edit(c text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_is_admin() or (not gl_is_suspended() and exists
       (select 1 from company_access where lower(email) = gl_email() and company = c and role = 'editor')) $$;

revoke execute on function public.gl_is_admin(), public.gl_is_suspended(), public.gl_can_read(text), public.gl_can_edit(text) from anon;

-- ---------- remove old rules ----------
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('recs','companies','company_access','admins','suspended') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
  for r in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and (coalesce(qual,'') ilike '%receipts%' or coalesce(with_check,'') ilike '%receipts%') loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;

alter table public.recs           enable row level security;
alter table public.companies      enable row level security;
alter table public.company_access enable row level security;
alter table public.admins         enable row level security;
alter table public.suspended      enable row level security;

-- ---------- records ----------
create policy gl_recs_read   on public.recs for select to authenticated using (gl_can_read(co));
create policy gl_recs_add    on public.recs for insert to authenticated with check (gl_can_edit(co));
create policy gl_recs_change on public.recs for update to authenticated using (gl_can_edit(co)) with check (gl_can_edit(co));
create policy gl_recs_delete on public.recs for delete to authenticated using (gl_can_edit(co));

-- ---------- companies and access lists ----------
create policy gl_companies_read  on public.companies for select to authenticated using (gl_can_read(name));
create policy gl_companies_admin on public.companies for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());

create policy gl_access_read  on public.company_access for select to authenticated using (gl_is_admin() or lower(email) = gl_email());
create policy gl_access_admin on public.company_access for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());

-- Each person can see only their own admin row; admins are added in the Supabase table editor.
create policy gl_admins_self on public.admins for select to authenticated using (lower(email) = gl_email() or gl_is_admin());

create policy gl_suspended_read  on public.suspended for select to authenticated using (gl_is_admin() or lower(email) = gl_email());
create policy gl_suspended_admin on public.suspended for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());

-- ---------- uploaded documents (bucket "receipts", folder = company name) ----------
create policy gl_files_read   on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and gl_can_read((storage.foldername(name))[1]));
create policy gl_files_add    on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and gl_can_edit((storage.foldername(name))[1]));
create policy gl_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and gl_can_edit((storage.foldername(name))[1]));

commit;

-- Check: signed in as a customer, this should list only their own companies:
--   select name from companies;
