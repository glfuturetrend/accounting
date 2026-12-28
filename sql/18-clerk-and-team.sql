-- GL Accounting — clerk access for the newer features, and safe numbering when several people work at once.
-- Run AFTER 13-clerk-role.sql, in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run more than once. One transaction: if anything fails, nothing changes.
-- If 34 and 40 are already in use: after running this file again, run 34, 37, 39 and 40 again too, in this order (they narrow these rules).
--
-- 1. A Clerk log-in may now also read and key in: temporary orders (tdo), purchase invoices (pur),
--    suppliers (sup), petty cash top-ups (ptc) and cash expenses (exp); and read debit notes (dn) so
--    invoice balances match what the accountant sees. Clerks still cannot delete anything, and still
--    cannot read payroll, staff, leave, claims, loans or statutory records.
-- 2. Quotation, credit note, debit note and temporary order numbers become unique within a company
--    (invoice, voucher and loan numbers already are). If two people save at the same moment, the app
--    takes the next free number automatically. If numbers are already used twice, this step is skipped
--    and the duplicates are listed in the Messages output; everything else still applies.

begin;

do $$ begin
  if to_regprocedure('public.gl_role(text)') is null then
    raise exception 'Run 13-clerk-role.sql first.';
  end if;
end $$;

-- ---------- 1. clerk access ----------
create or replace function public.gl_can_read_t(c text, t text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_can_read(c) and (gl_is_admin() or gl_demo_owns(c) or gl_role(c) <> 'clerk'
       or t = any (array['set','cust','sale','quo','cn','dn','appt','mem','tdo','pur','sup','ptc','exp'])) $$;

create or replace function public.gl_can_edit_t(c text, t text) returns boolean
  language sql stable security definer set search_path = public as
  $$ select gl_can_edit(c) or (not gl_is_suspended() and gl_role(c) = 'clerk'
       and t = any (array['sale','quo','cust','appt','mem','tdo','pur','sup','ptc','exp'])) $$;

-- Clerks can open the documents attached to the records they can see.
drop policy if exists gl_files_read on storage.objects;
create policy gl_files_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and gl_can_read((storage.foldername(name))[1])
    and (gl_role((storage.foldername(name))[1]) <> 'clerk' or gl_is_admin() or exists (
      select 1 from public.recs r where r.co = (storage.foldername(name))[1] and r.id = (storage.foldername(name))[2]
        and r.t = any (array['set','cust','sale','quo','cn','dn','appt','mem','tdo','pur','sup','ptc','exp']))));

-- ---------- 2. unique document numbers ----------
do $$ declare d text; begin
  select string_agg(format('%s %s %s (%s times)', co, t, no, n), '; ') into d from (
    select co, t, data->>'no' as no, count(*) as n from public.recs
    where t in ('sale','exp','loan','quo','cn','dn','tdo') and coalesce(data->>'no','') <> ''
    group by 1, 2, 3 having count(*) > 1) x;
  if d is not null then
    raise notice 'Unique numbers NOT turned on for quotations / credit notes / debit notes / temporary orders. These numbers are used more than once — renumber them in the app, then run this file again: %', d;
  else
    drop index if exists public.recs_unique_no;
    create unique index recs_unique_no on public.recs (co, t, (data->>'no'))
      where t in ('sale','exp','loan','quo','cn','dn','tdo') and coalesce(data->>'no','') <> '';
    raise notice 'Unique numbers are on for invoices, vouchers, loans, quotations, credit notes, debit notes and temporary orders.';
  end if;
end $$;

commit;

-- Check (optional): should list sale, exp, loan, quo, cn, dn, tdo
--   select indexdef from pg_indexes where indexname = 'recs_unique_no';
