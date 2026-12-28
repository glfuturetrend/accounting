-- GL Accounting — log-in roles per company: Accountant ('editor'), Clerk ('clerk'), Viewer ('viewer').
-- A Clerk can read and key in only quotations, sales invoices, credit notes (read), customers, appointments
-- and members (plus the company settings, read only, for the letterhead). They never see payroll, staff,
-- purchases, expenses, loans or reports, cannot delete records, and cannot submit e-Invoices.
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
-- Needs 01-security.sql (and 02-upgrade.sql for the change history) first.
-- If 34 and 40 are already in use: after running this file again, run 18, 34, 37, 39 and 40 again too, in this order (they narrow these rules).

begin;

-- The role of the signed-in email for one company ('' when none).
create or replace function public.gl_role(c text) returns text
  language sql stable security definer set search_path = public as
  $$ select coalesce((select role from company_access where lower(email) = gl_email() and company = c limit 1), '') $$;

-- May read a record of type t in company c?
create or replace function public.gl_can_read_t(c text, t text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_can_read(c) and (gl_is_admin() or gl_demo_owns(c) or gl_role(c) <> 'clerk'
       or t = any (array['set','cust','sale','quo','cn','appt','mem'])) $$;

-- May add or change a record of type t in company c?
create or replace function public.gl_can_edit_t(c text, t text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_can_edit(c) or (not gl_is_suspended() and gl_role(c) = 'clerk'
       and t = any (array['sale','quo','cust','appt','mem'])) $$;

revoke execute on function public.gl_role(text), public.gl_can_read_t(text, text), public.gl_can_edit_t(text, text) from public, anon;
grant execute on function public.gl_role(text), public.gl_can_read_t(text, text), public.gl_can_edit_t(text, text) to authenticated;

-- Records: reading and writing now look at the record type. Deleting still needs full (Accountant) access.
drop policy if exists gl_recs_read   on public.recs;
drop policy if exists gl_recs_add    on public.recs;
drop policy if exists gl_recs_change on public.recs;
drop policy if exists gl_recs_delete on public.recs;
create policy gl_recs_read   on public.recs for select to authenticated using (gl_can_read_t(co, t));
create policy gl_recs_add    on public.recs for insert to authenticated with check (gl_can_edit_t(co, t));
create policy gl_recs_change on public.recs for update to authenticated using (gl_can_edit_t(co, t)) with check (gl_can_edit_t(co, t));
create policy gl_recs_delete on public.recs for delete to authenticated using (gl_can_edit(co));

-- Change history: a Clerk sees only the history of the record types they can read.
do $$ begin
  if to_regclass('public.recs_audit') is not null then
    drop policy if exists gl_audit_read on public.recs_audit;
    create policy gl_audit_read on public.recs_audit for select to authenticated using (gl_can_read_t(co, t));
  end if;
end $$;

-- Uploaded documents (folder = company/record id/...): a Clerk may read files of the records they can read,
-- and add files (for example a photo on a sales invoice). Nobody but an admin deletes or overwrites a file.
drop policy if exists gl_files_read on storage.objects;
create policy gl_files_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and gl_can_read((storage.foldername(name))[1])
    and (gl_role((storage.foldername(name))[1]) <> 'clerk' or gl_is_admin() or exists (
      select 1 from public.recs r where r.co = (storage.foldername(name))[1] and r.id = (storage.foldername(name))[2]
        and r.t = any (array['set','cust','sale','quo','cn','appt','mem']))));
drop policy if exists gl_files_add on storage.objects;
create policy gl_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (gl_can_edit((storage.foldername(name))[1])
    or (not gl_is_suspended() and gl_role((storage.foldername(name))[1]) = 'clerk')));

-- Company logo: Accountants and admins only.
create or replace function public.gl_set_logo(c text, logo text) returns text
  language plpgsql volatile security definer set search_path = public as $$
declare sid text;
begin
  if coalesce(gl_email(), '') = '' or not gl_can_read(c) or (gl_is_suspended() and not gl_is_admin()) or gl_role(c) = 'clerk' then raise exception 'Not allowed'; end if;
  logo := nullif(logo, '');
  if logo is not null and (length(logo) > 600000 or logo !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$') then
    raise exception 'Please use a PNG or JPG picture under 450 KB';
  end if;
  select id into sid from recs where co = c and t = 'set' order by id limit 1;
  if sid is null then
    if logo is null then return null; end if;
    sid := 'set-' || replace(gen_random_uuid()::text, '-', '');
    insert into recs (id, co, t, data) values (sid, c, 'set', jsonb_build_object(
      'id', sid, 'co', c, 't', 'set', 'logo', logo, 'u', (extract(epoch from now()) * 1000)::bigint));
  elsif logo is null then
    update recs set data = (data - 'logo') || jsonb_build_object('u', (extract(epoch from now()) * 1000)::bigint) where id = sid;
  else
    update recs set data = data || jsonb_build_object('logo', logo, 'u', (extract(epoch from now()) * 1000)::bigint) where id = sid;
  end if;
  return sid;
end $$;
revoke execute on function public.gl_set_logo(text, text) from public, anon;
grant execute on function public.gl_set_logo(text, text) to authenticated;

commit;

-- Check: should list gl_recs_read, gl_recs_add, gl_recs_change, gl_recs_delete
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'recs' order by 1;
