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
--   * company clerks (role 'clerk')  : sales, quotations, customers, appointments, members only (13-clerk-role.sql)
--   * company viewers (any other role): read only
--   * demo accounts (table demos)    : the admin screens, but only for companies they create themselves
--                                      (an empty sandbox); they can never see any other company
--   * suspended emails               : view only (no changes), until reactivated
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

-- ---------- demo accounts: a sandbox with the admin screens ----------
create table if not exists public.demos (email text primary key, added_at timestamptz not null default now());
alter table public.companies add column if not exists demo_owner text;
-- Company names must be unique, so a demo can never create a company with a real company's name.
create unique index if not exists companies_name_uq on public.companies (name);

-- ---------- helpers ----------
create or replace function public.gl_email() returns text
  language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.gl_is_admin() returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_email() <> '' and exists (select 1 from admins where lower(email) = gl_email()) $$;

create or replace function public.gl_is_suspended() returns boolean
  language sql stable security definer set search_path = public as
  $$ select exists (select 1 from suspended where lower(email) = gl_email()) $$;

create or replace function public.gl_is_demo() returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_email() <> '' and not gl_is_suspended() and exists (select 1 from demos where lower(email) = gl_email()) $$;

-- A demo account owns the companies it created (companies.demo_owner = its email).
create or replace function public.gl_demo_owns(c text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_is_demo() and exists (select 1 from companies where name = c and lower(demo_owner) = gl_email()) $$;

create or replace function public.gl_can_read(c text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_is_admin() or gl_demo_owns(c) or exists
       (select 1 from company_access where lower(email) = gl_email() and company = c) $$;  -- suspended: view only (see 10-suspend-view-only.sql)

create or replace function public.gl_can_edit(c text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_is_admin() or gl_demo_owns(c) or (not gl_is_suspended() and exists
       (select 1 from company_access where lower(email) = gl_email() and company = c and role = 'editor')) $$;

revoke execute on function public.gl_is_admin(), public.gl_is_suspended(), public.gl_can_read(text), public.gl_can_edit(text),
  public.gl_is_demo(), public.gl_demo_owns(text) from public, anon;
grant execute on function public.gl_is_admin(), public.gl_is_suspended(), public.gl_can_read(text), public.gl_can_edit(text),
  public.gl_is_demo(), public.gl_demo_owns(text) to authenticated;

-- ---------- remove old rules ----------
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('recs','companies','company_access','admins','suspended','demos') loop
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
alter table public.demos          enable row level security;

-- ---------- records ----------
create policy gl_recs_read   on public.recs for select to authenticated using (gl_can_read(co));
create policy gl_recs_add    on public.recs for insert to authenticated with check (gl_can_edit(co));
create policy gl_recs_change on public.recs for update to authenticated using (gl_can_edit(co)) with check (gl_can_edit(co));
create policy gl_recs_delete on public.recs for delete to authenticated using (gl_can_edit(co));

-- ---------- companies and access lists ----------
create policy gl_companies_read  on public.companies for select to authenticated using (gl_can_read(name));
create policy gl_companies_admin on public.companies for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());
-- Demo accounts: add, change and delete only their own sandbox companies.
create policy gl_companies_demo_add on public.companies for insert to authenticated
  with check (gl_is_demo() and lower(demo_owner) = gl_email());
create policy gl_companies_demo_change on public.companies for update to authenticated
  using (gl_demo_owns(name)) with check (gl_is_demo() and lower(demo_owner) = gl_email());
create policy gl_companies_demo_delete on public.companies for delete to authenticated using (gl_demo_owns(name));

create policy gl_access_read  on public.company_access for select to authenticated using (gl_is_admin() or lower(email) = gl_email());
create policy gl_access_admin on public.company_access for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());
create policy gl_access_demo  on public.company_access for all    to authenticated using (gl_demo_owns(company)) with check (gl_demo_owns(company));

-- Each person can see only their own admin row; admins are added in the Supabase table editor.
create policy gl_admins_self on public.admins for select to authenticated using (lower(email) = gl_email() or gl_is_admin());

create policy gl_demos_read  on public.demos for select to authenticated using (gl_is_admin() or lower(email) = gl_email());
create policy gl_demos_admin on public.demos for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());

create policy gl_suspended_read  on public.suspended for select to authenticated using (gl_is_admin() or lower(email) = gl_email());
create policy gl_suspended_admin on public.suspended for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());

-- ---------- uploaded documents (bucket "receipts", folder = company name) ----------
create policy gl_files_read   on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and gl_can_read((storage.foldername(name))[1]));
create policy gl_files_add    on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and gl_can_edit((storage.foldername(name))[1]));
-- Files are never deleted by customer log-ins (deleting a record keeps its document); only an admin,
-- or a demo account in its own sandbox, may delete a file. Nobody may overwrite one (no update policy).
create policy gl_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (gl_is_admin() or gl_demo_owns((storage.foldername(name))[1])));

-- Keep the Clerk role rules (from 13-clerk-role.sql) if they were installed.
do $$ begin
  if to_regprocedure('public.gl_can_read_t(text, text)') is not null then
    drop policy gl_recs_read on public.recs; drop policy gl_recs_add on public.recs; drop policy gl_recs_change on public.recs;
    create policy gl_recs_read   on public.recs for select to authenticated using (public.gl_can_read_t(co, t));
    create policy gl_recs_add    on public.recs for insert to authenticated with check (public.gl_can_edit_t(co, t));
    create policy gl_recs_change on public.recs for update to authenticated using (public.gl_can_edit_t(co, t)) with check (public.gl_can_edit_t(co, t));
    drop policy gl_files_read on storage.objects; drop policy gl_files_add on storage.objects;
    create policy gl_files_read on storage.objects for select to authenticated
      using (bucket_id = 'receipts' and public.gl_can_read((storage.foldername(name))[1])
        and (public.gl_role((storage.foldername(name))[1]) <> 'clerk' or public.gl_is_admin() or exists (
          select 1 from public.recs r where r.co = (storage.foldername(name))[1] and r.id = (storage.foldername(name))[2]
            and r.t = any (array['set','cust','sale','quo','cn','appt','mem']))));
    create policy gl_files_add on storage.objects for insert to authenticated
      with check (bucket_id = 'receipts' and (public.gl_can_edit((storage.foldername(name))[1])
        or (not public.gl_is_suspended() and public.gl_role((storage.foldername(name))[1]) = 'clerk')));
  end if;
end $$;

-- Keep the staff leave-document upload rule (from 09-leave-docs.sql) if it was installed.
do $$ begin
  if to_regprocedure('public.gl_leave_doc_ok(text)') is not null then
    create policy gl_files_staff_doc on storage.objects for insert to anon
      with check (bucket_id = 'receipts' and public.gl_leave_doc_ok(name));
  end if;
end $$;

commit;

-- Check: signed in as a customer, this should list only their own companies:
--   select name from companies;
