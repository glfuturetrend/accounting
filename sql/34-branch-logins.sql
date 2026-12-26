-- GL Accounting — limit a log-in to one branch (Gold and above). Run after 33. Safe to run again.
--
-- company_access.branch: null = all branches (every log-in today), '' = Head office only, otherwise the branch id.
-- A limited log-in can read and change only its own branch's records. It also reads what the branches share (company
-- settings, customers, suppliers, stock items, members), may add or change customers, suppliers and members, and may not
-- change company settings or stock items. Everything else (bank, journals, loans, statutory files, projects …) is closed to it.
-- Log-ins with no branch work exactly as before.

alter table public.company_access add column if not exists branch text;
comment on column public.company_access.branch is 'null = all branches, '''' = Head office only, else the id of the one branch this log-in may see';

-- Is the signed-in person limited to a branch in any company? (asked once per query, so other log-ins stay fast)
create or replace function public.gl_br_user() returns boolean language sql stable security definer set search_path to 'public' as
$$ select exists (select 1 from company_access where lower(email) = gl_email() and branch is not null) $$;

-- The branch the signed-in person is limited to in company c; null = no limit.
create or replace function public.gl_my_branch(c text) returns text language plpgsql stable security definer set search_path to 'public' as
$$ declare b text;
begin
  select branch into b from company_access where lower(email) = gl_email() and company = c order by branch nulls last limit 1;
  if b is null or gl_admin_on(c) or gl_demo_owns(c) then return null; end if;
  return b;
end $$;

-- The branch a record belongs to ('' = Head office), by the same rules as the portal: credit / debit notes follow their invoice;
-- payroll, leave and attendance follow the staff member, and so do claims with no branch of their own; an asset follows its bill.
-- Two staff with the same name in different branches cannot be told apart, so no limited log-in sees those ('#').
create or replace function public.gl_rec_branch(c text, t text, d jsonb) returns text language plpgsql stable security definer set search_path to 'public' as
$$ declare b text := d ->> 'br'; x text;
begin
  if t in ('cn', 'dn') then
    select coalesce(s.data ->> 'br', '') into x from recs s where s.co = c and s.t = 'sale' and s.data ->> 'no' = d ->> 'inv' and coalesce(s.data ->> 'no', '') <> '' limit 1;
    b := coalesce(x, b);
  elsif t in ('pay', 'leave', 'att') or (t = 'claim' and b is null) then
    select case when count(distinct coalesce(s.data ->> 'br', '')) > 1 then '#' else max(coalesce(s.data ->> 'br', '')) end into b
      from recs s where s.co = c and s.t = 'staff' and s.data ->> 'name' = d ->> 'staff';
  elsif t = 'fa' and b is null then
    select r.data ->> 'br' into b from recs r where r.id = coalesce(nullif(d ->> 'billId', ''), d ->> 'expId') and r.co = c;
  elsif t = 'rpt' then b := d #>> '{tpl,br}';
  end if;
  return coalesce(b, '');
end $$;

create or replace function public.gl_br_see(c text, t text, d jsonb) returns boolean language plpgsql stable security definer set search_path to 'public' as
$$ declare b text := gl_my_branch(c);
begin
  if b is null or t in ('set', 'cust', 'sup', 'item', 'mem') then return true; end if;
  if t not in ('sale', 'quo', 'so', 'tdo', 'cn', 'dn', 'po', 'pur', 'exp', 'claim', 'staff', 'pay', 'leave', 'att', 'fa', 'appt', 'rpt') then return false; end if;
  return gl_rec_branch(c, t, d) = b;
end $$;

create or replace function public.gl_br_write(c text, t text, i text, d jsonb) returns boolean language plpgsql stable security definer set search_path to 'public' as
$$ declare b text := gl_my_branch(c);
begin
  if b is null or t in ('cust', 'sup', 'mem') then return true; end if;
  if t in ('set', 'item') or not gl_br_see(c, t, d) then return false; end if;
  -- a second staff member with the name of someone in another branch would mix up their payroll
  return not (t = 'staff' and exists (select 1 from recs s where s.co = c and s.t = 'staff' and s.id <> i
         and s.data ->> 'name' = d ->> 'name' and coalesce(s.data ->> 'br', '') <> b));
end $$;

-- What a limited log-in needs from records it cannot see: the highest number used in each series of the whole company (so numbers
-- are never used twice), and which of its own invoices are already in a consolidated e-Invoice. No names, dates or amounts.
create or replace function public.gl_used_nos(c text) returns jsonb language sql stable security definer set search_path to 'public' as
$$ with ok as materialized (select x from unnest(array['sale', 'quo', 'so', 'tdo', 'cn', 'dn', 'po', 'pur', 'exp', 'appt', 'mem']) x where gl_can_read_t(c, x))
   select case when gl_can_read(c) then jsonb_build_object(
     'nos', coalesce((select jsonb_object_agg(k, l) from (
        select k, jsonb_agg(p || lpad(m::text, 4, '0')) l from (
          select k, (regexp_match(no, '^(.*-)\d{1,9}$'))[1] p, max((regexp_match(no, '-(\d{1,9})$'))[1]::bigint) m from (
            select r.t k, r.data ->> 'no' no from recs r where r.co = c and r.t in (select x from ok)
            union all
            select case r.t when 'pur' then 'PV' else 'OR' end, q ->> 'no' from recs r,
              jsonb_array_elements(case when jsonb_typeof(r.data -> 'pays') = 'array' then r.data -> 'pays' else '[]'::jsonb end) q
              where r.co = c and r.t in ('sale', 'pur') and r.t in (select x from ok)) n
          where no ~ '-\d\d-\d{1,9}$' group by 1, 2) g group by k) o), '{}'::jsonb),
     'ce', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'no', e.data ->> 'no', 'u', coalesce(e.data ->> 'einvUuid', ''), 's', coalesce(e.data ->> 'einvStatus', '')))
        from recs e, jsonb_array_elements_text(case when jsonb_typeof(e.data -> 'sales') = 'array' then e.data -> 'sales' else '[]'::jsonb end) x
        join recs s on s.id = x where e.co = c and e.t = 'ceinv' and s.co = c and s.t = 'sale' and gl_can_read_t(c, 'sale') and gl_br_see(c, 'sale', s.data)), '[]'::jsonb)) end $$;

-- ---------- the rules ----------
drop policy if exists gl_recs_read on public.recs;
create policy gl_recs_read on public.recs for select to authenticated
  using (gl_can_read_t(co, t) and (not (select gl_br_user()) or gl_br_see(co, t, data)));
drop policy if exists gl_recs_add on public.recs;
create policy gl_recs_add on public.recs for insert to authenticated
  with check (gl_can_edit_t(co, t) and (not (select gl_br_user()) or gl_br_write(co, t, id, data)));
drop policy if exists gl_recs_change on public.recs;
create policy gl_recs_change on public.recs for update to authenticated
  using (gl_can_edit_t(co, t) and (not (select gl_br_user()) or gl_br_write(co, t, id, data)))
  with check (gl_can_edit_t(co, t) and (not (select gl_br_user()) or gl_br_write(co, t, id, data)));
-- shared records (customers, suppliers, members) may be used by another branch, so a limited log-in cannot delete them
drop policy if exists gl_recs_delete on public.recs;
create policy gl_recs_delete on public.recs for delete to authenticated
  using (gl_can_edit(co) and (not (select gl_br_user()) or gl_my_branch(co) is null
         or (t not in ('cust', 'sup', 'mem') and gl_br_write(co, t, id, data))));

-- Change history: only of records the log-in may see, before and after the change.
drop policy if exists gl_audit_read on public.recs_audit;
create policy gl_audit_read on public.recs_audit for select to authenticated
  using (gl_can_read_t(co, t) and (not (select gl_br_user())
         or ((old is null or gl_br_see(co, t, old -> 'data')) and (new is null or gl_br_see(co, t, new -> 'data')))));

-- Files: a limited log-in opens only the files of records it may see.
create or replace function public.gl_br_file(c text, i text) returns boolean language sql stable security definer set search_path to 'public' as
$$ select gl_my_branch(c) is null or exists (select 1 from recs r where r.id = i and r.co = c and gl_can_read_t(c, r.t) and gl_br_see(c, r.t, r.data)) $$;
drop policy if exists gl_files_read on storage.objects;
create policy gl_files_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and gl_can_read((storage.foldername(name))[1])
    and (gl_role((storage.foldername(name))[1]) <> 'clerk' or gl_is_admin()
      or exists (select 1 from recs r where r.co = (storage.foldername(objects.name))[1] and r.id = (storage.foldername(objects.name))[2]
                 and r.t = any (array['set','cust','sale','quo','cn','dn','appt','mem','tdo','pur','sup','ptc','exp'])))
    and (not (select gl_br_user()) or gl_br_file((storage.foldername(name))[1], (storage.foldername(name))[2])));

-- The company logo is a company setting.
create or replace function public.gl_set_logo(c text, logo text)
 returns text language plpgsql security definer set search_path to 'public'
as $function$
declare sid text;
begin
  if coalesce(gl_email(), '') = '' or not gl_can_read(c) or (gl_is_suspended() and not gl_is_admin()) or gl_role(c) = 'clerk'
     or gl_my_branch(c) is not null then raise exception 'Not allowed'; end if;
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
end $function$;

-- ---------- accounting firms manage their own clients' log-ins ----------
-- Fix: for someone who is not firm staff this answered "unknown" instead of "no", which the checks below let through.
create or replace function public.gl_firm_can_manage(f text, c text) returns boolean language sql stable security definer set search_path to 'public' as
$$ select coalesce(gl_firm_role(f) in ('owner', 'accountant'), false) and exists (select 1 from firm_clients where firm_id = f and company = c) $$;
drop function if exists public.gl_firm_client_access(text, text);
create function public.gl_firm_client_access(f text, c text) returns table (email text, role text, staff boolean, branch text)
 language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not gl_firm_can_manage(f, c) then raise exception 'Only the firm owner or an accountant can see this client''s log-ins'; end if;
  return query select lower(a.email), a.role, exists (select 1 from firm_staff s where s.firm_id = f and lower(s.email) = lower(a.email)), a.branch
    from company_access a where a.company = c order by 3 desc, 1;
end $function$;

-- Changing the role keeps the branch limit.
create or replace function public.gl_firm_set_access(f text, c text, em text, r text) returns void
 language plpgsql security definer set search_path to 'public'
as $function$
declare e text := lower(btrim(em)); b text;
begin
  if gl_is_suspended() then raise exception 'Your account is paused'; end if;
  if not gl_firm_can_manage(f, c) then raise exception 'Only the firm owner or an accountant can manage this client''s log-ins'; end if;
  if r not in ('editor','clerk','viewer') then raise exception 'Unknown role'; end if;
  if e = '' or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address'; end if;
  if exists (select 1 from firm_staff s where s.firm_id = f and lower(s.email) = e) then raise exception 'This is one of your firm staff — change staff roles in the Staff section'; end if;
  select a.branch into b from company_access a where a.company = c and lower(a.email) = e order by a.branch nulls last limit 1;
  delete from company_access a where a.company = c and lower(a.email) = e;
  insert into company_access (email, company, role, branch) values (e, c, r, b);
end $function$;

create or replace function public.gl_firm_set_branch(f text, c text, em text, b text) returns void
 language plpgsql security definer set search_path to 'public'
as $function$
declare e text := lower(btrim(em));
begin
  if gl_is_suspended() then raise exception 'Your account is paused'; end if;
  if not gl_firm_can_manage(f, c) then raise exception 'Only the firm owner or an accountant can manage this client''s log-ins'; end if;
  if exists (select 1 from firm_staff s where s.firm_id = f and lower(s.email) = e) then raise exception 'Your firm staff always see every branch'; end if;
  if coalesce(b, '') <> '' and not exists (select 1 from recs s, jsonb_array_elements(case when jsonb_typeof(s.data -> 'brs') = 'array' then s.data -> 'brs' else '[]'::jsonb end) x
       where s.co = c and s.t = 'set' and x ->> 'id' = b) then raise exception 'This branch is not on the company''s list'; end if;
  update company_access a set branch = b where a.company = c and lower(a.email) = e;
  if not found then raise exception 'This log-in was not found'; end if;
end $function$;

revoke all on function public.gl_br_user(), public.gl_my_branch(text), public.gl_rec_branch(text, text, jsonb), public.gl_br_see(text, text, jsonb),
  public.gl_br_write(text, text, text, jsonb), public.gl_used_nos(text), public.gl_br_file(text, text), public.gl_set_logo(text, text),
  public.gl_firm_client_access(text, text), public.gl_firm_set_access(text, text, text, text), public.gl_firm_set_branch(text, text, text, text) from public, anon, authenticated;
grant execute on function public.gl_br_user(), public.gl_my_branch(text), public.gl_br_see(text, text, jsonb), public.gl_br_write(text, text, text, jsonb),
  public.gl_used_nos(text), public.gl_br_file(text, text), public.gl_set_logo(text, text), public.gl_firm_client_access(text, text),
  public.gl_firm_set_access(text, text, text, text), public.gl_firm_set_branch(text, text, text, text) to authenticated;
