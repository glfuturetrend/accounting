-- GL Accounting — upgrade: unique document numbers, period lock, change history, faster loading.
-- Run AFTER 01-security.sql, in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run more than once. One transaction: if anything fails, nothing changes.

begin;

do $$ begin
  if to_regprocedure('public.gl_can_read(text)') is null then
    raise exception 'Run 01-security.sql first.';
  end if;
end $$;

-- ---------- 1. faster loading (the app now loads one company at a time) ----------
create index if not exists recs_co_t on public.recs (co, t);

-- ---------- 2. no duplicate invoice, voucher or loan numbers within a company ----------
-- Existing duplicates must be renumbered first; this lists them and stops.
do $$ declare d text; begin
  select string_agg(format('%s %s %s (%s times)', co, t, no, n), '; ') into d from (
    select co, t, data->>'no' as no, count(*) as n from public.recs
    where t in ('sale','exp','loan') and coalesce(data->>'no','') <> ''
    group by 1, 2, 3 having count(*) > 1) x;
  if d is not null then
    raise exception 'These numbers are used more than once. Renumber them in the app, then run this again: %', d;
  end if;
end $$;
create unique index if not exists recs_unique_no on public.recs (co, t, (data->>'no'))
  where t in ('sale','exp','loan') and coalesce(data->>'no','') <> '';

-- ---------- 3. period lock ----------
-- Records dated on or before the company's lock date (Staff & Setup) cannot be added, changed or deleted.
-- Payments added later to a locked invoice or payroll are allowed if dated after the lock date.
-- The last day of a payroll month, e.g. 2026-11 -> 2026-11-30 (see sql/35-month-lock.sql).
create or replace function public.gl_month_end(m text) returns text
  language sql immutable set search_path = public as $$
  select case when m ~ '^\d{4}-(0[1-9]|1[0-2])' and left(m, 4) <> '0000'
    then to_char(make_date(left(m, 4)::int, substr(m, 6, 2)::int, 1) + interval '1 month' - interval '1 day', 'YYYY-MM-DD')
    else left(m, 7) || '-31' end $$;

create or replace function public.gl_rec_date(t text, d jsonb) returns text
  language sql immutable set search_path = public as $$
  select case
    when t = 'stat' and coalesce(d->>'date','') <> '' then d->>'date'  -- EPF, SOCSO and tax payments: the day paid
    when t in ('pay','stat') then case when coalesce(d->>'month','') <> '' then gl_month_end(d->>'month') end
    when t = 'leave' then nullif(d->>'from', '')
    when t = 'claim' then coalesce(nullif(d->>'date', ''), nullif(d->>'from', ''))
    when t in ('cust','sup','staff','set','cp204','idate','mem') then null
    else nullif(d->>'date', '') end $$;

create or replace function public.gl_lock_of(c text) returns text
  language sql stable security definer set search_path = public as $$
  select data->>'lockdt' from recs
  where t = 'set' and co = c and coalesce(data->>'lockdt', '') ~ '^\d{4}-\d{2}-\d{2}$' limit 1 $$;

-- The payments of one record dated on or before the lock date: only what counts in the books (date, amount, how it was paid), not numbers or notes.
create or replace function public.gl_locked_pays(t text, d jsonb, lk text) returns jsonb
  language sql immutable set search_path = public as $$
  with p as (
    select 0 as n, jsonb_build_object('d', d->'paidDate', 'm', d->'paidMethod', 'bk', d->'paidBk')
      || case when t = 'claim' then jsonb_build_object('a', d->'amt', 'k', d->'status') else '{}'::jsonb end as v
      where t in ('pay','claim') and coalesce(d->>'paidDate','') <> '' and d->>'paidDate' <= lk
    union all
    select x.n, x.v from jsonb_array_elements(case when jsonb_typeof(d->'pays') = 'array' then d->'pays' else '[]'::jsonb end) with ordinality x(v, n)
      where t in ('sale','pur','pay') and jsonb_typeof(x.v) = 'object'
        and coalesce(nullif(x.v->>'d',''), case when t = 'pay' then null else nullif(d->>'date','') end) <= lk)
  , q as (select (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(p.v) e
      where e.key = any (array['k','d','a','fa','m','bk','fac','fd','who','rf','ct','rel','ac','off','rb','rbd']) and e.value not in ('null'::jsonb, '""'::jsonb)) as v from p)
  select coalesce(jsonb_agg(q.v order by q.v), '[]'::jsonb) from q $$;  -- the order of the payments does not count

create or replace function public.gl_recs_guard() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  lk text; od text; nd text; op jsonb; np jsonb; i int;
  pay_keys text[] := array['pays','paidDate','paidMethod','paidRef','paidIn','inv','u',
                            'einvUuid','einvLong','einvStatus','einvErr','einvSubUid','einvAt'];  -- payments and LHDN results
  msg text;
begin
  -- The company settings hold the lock date: only admins may delete them or turn them into something else while a lock is set.
  if tg_op <> 'INSERT' and old.t = 'set' and coalesce(old.data->>'lockdt', '') <> '' and not (gl_is_admin() or gl_demo_owns(old.co)) then
    if tg_op = 'DELETE' then raise exception 'Only an admin can change the lock date'; end if;
    if new.t <> 'set' or new.co <> old.co then raise exception 'Only an admin can change the lock date'; end if;
  end if;

  -- The lock date itself: only admins may change it.
  if tg_op <> 'DELETE' and new.t = 'set' then
    if coalesce(new.data->>'lockdt', '') is distinct from
       coalesce(case when tg_op = 'UPDATE' then old.data->>'lockdt' end, '') and not (gl_is_admin() or gl_demo_owns(new.co)) then
      raise exception 'Only an admin can change the lock date';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' and old.t = 'set' then return old; end if;

  -- Moved to another company: it may not take anything out of a closed month of the first one.
  if tg_op = 'UPDATE' then
    if old.co <> new.co then
      lk := gl_lock_of(old.co);
      if lk is not null and (coalesce(gl_rec_date(old.t, old.data), '9') <= lk or gl_locked_pays(old.t, old.data, lk) <> '[]'::jsonb) then
        raise exception 'This record is in a locked period (up to %)', lk;
      end if;
    end if;
  end if;

  lk := gl_lock_of(case when tg_op = 'DELETE' then old.co else new.co end);
  if lk is null then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op <> 'INSERT' then od := gl_rec_date(old.t, old.data); end if;
  if tg_op <> 'DELETE' then nd := gl_rec_date(new.t, new.data); end if;
  if (od is null or od > lk) and (nd is null or nd > lk) then
    -- A later record: only the money that moved inside the locked period must stay as it is.
    op := '[]'::jsonb; np := '[]'::jsonb;
    if tg_op <> 'INSERT' then op := gl_locked_pays(old.t, old.data, lk); end if;
    if tg_op <> 'DELETE' then np := gl_locked_pays(new.t, new.data, lk); end if;
    if op is distinct from np then
      raise exception 'A payment on this record is dated in a locked period (up to %)', lk;
    end if;
    if tg_op = 'UPDATE' and old.t = 'pay' and op <> '[]'::jsonb and (old.data - pay_keys - 'paidBk') is distinct from (new.data - pay_keys - 'paidBk') then
      raise exception 'A payment on this record is dated in a locked period (up to %)', lk;
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  msg := format('This record is in a locked period (up to %s)', lk);
  if tg_op <> 'UPDATE' or od is null or od > lk then raise exception '%', msg; end if;

  -- Changing a locked record: only later payments may be added.
  if old.co <> new.co or old.t <> new.t or (old.data - pay_keys) is distinct from (new.data - pay_keys) then
    raise exception '%', msg;
  end if;
  op := coalesce(old.data->'pays', '[]'::jsonb); np := coalesce(new.data->'pays', '[]'::jsonb);
  if jsonb_array_length(np) < jsonb_array_length(op) then raise exception '%', msg; end if;
  for i in 0 .. jsonb_array_length(op) - 1 loop
    -- The bank rebate of a payment made after the lock date can still be added or corrected (it often comes in later).
    if op->i is distinct from np->i and not coalesce(op->i->>'d' > lk and np->i->>'d' > lk
         and coalesce(nullif(op->i->>'rbd', ''), op->i->>'d') > lk and coalesce(nullif(np->i->>'rbd', ''), np->i->>'d') > lk
         and (select jsonb_object_agg(key, value) from jsonb_each(op->i) where key not in ('rb', 'rbd') and value not in ('null'::jsonb, '""'::jsonb))
           = (select jsonb_object_agg(key, value) from jsonb_each(np->i) where key not in ('rb', 'rbd') and value not in ('null'::jsonb, '""'::jsonb)), false) then
      raise exception '%', msg;
    end if;
  end loop;
  for i in jsonb_array_length(op) .. jsonb_array_length(np) - 1 loop
    if coalesce(np->i->>'d', '') <= lk then raise exception '% — new payments must be dated after the lock date', msg; end if;
  end loop;
  if coalesce(old.data->>'paidDate', '') is distinct from coalesce(new.data->>'paidDate', '')
     and (coalesce(nullif(old.data->>'paidDate', ''), '9') <= lk or coalesce(nullif(new.data->>'paidDate', ''), '9') <= lk) then
    raise exception '% — the payment date must be after the lock date', msg;
  end if;
  if coalesce(old.data->>'paidIn', '') is distinct from coalesce(new.data->>'paidIn', '')
     and (gl_month_end(coalesce(nullif(old.data->>'paidIn', ''), '9999-99')) <= lk or gl_month_end(coalesce(nullif(new.data->>'paidIn', ''), '9999-99')) <= lk) then
    raise exception '%', msg;
  end if;
  return new;
end $$;

-- Internal helpers: only the trigger uses them (it runs as the owner), so nobody may call them directly.
revoke execute on function public.gl_month_end(text), public.gl_rec_date(text, jsonb), public.gl_lock_of(text), public.gl_locked_pays(text, jsonb, text) from public, anon, authenticated;

-- New records are checked after the insert, so "insert ... on conflict update" (how the app saves) on an existing record is only checked by the update step.
create or replace trigger gl_recs_guard before update or delete on public.recs
  for each row execute function public.gl_recs_guard();
create or replace trigger gl_recs_guard_new after insert on public.recs
  for each row execute function public.gl_recs_guard();

-- A real LHDN number is never lost to an older copy of the record (see sql/36-einvoice-keep.sql).
create or replace function public.gl_recs_einv_keep() returns trigger
  language plpgsql set search_path = public as $$
declare k text;
begin
  if old.t in ('sale','pur','exp','ceinv') and coalesce(old.data->>'einvUuid', '') <> ''
     and coalesce(old.data->>'einvStatus', '') in ('Submitted','Valid','Cancelled')
     and ((coalesce(new.data->>'einvUuid', '') = '' and old.data->>'einvStatus' <> 'Cancelled')
       or (new.data->>'einvUuid' = old.data->>'einvUuid'
           and (coalesce(new.data->>'einvStatus', '') in ('', 'Sending')
             or (old.data->>'einvStatus' in ('Valid','Cancelled') and new.data->>'einvStatus' = 'Submitted')
             or (old.data->>'einvStatus' = 'Cancelled' and new.data->>'einvStatus' = 'Valid')))) then
    foreach k in array array['einvUuid','einvLong','einvStatus','einvErr','einvSubUid','einvAt'] loop
      if old.data ? k then new.data := new.data || jsonb_build_object(k, old.data->k); else new.data := new.data - k; end if;
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.gl_recs_einv_keep() from public, anon, authenticated;

drop trigger if exists gl_recs_einv_keep on public.recs;
create trigger gl_recs_einv_keep before update on public.recs
  for each row execute function public.gl_recs_einv_keep();

-- ---------- 4. change history ----------
create table if not exists public.recs_audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  by_email text,
  action text not null,
  rec_id text not null,
  co text,
  t text,
  old jsonb,
  new jsonb
);
create index if not exists recs_audit_rec on public.recs_audit (rec_id, at desc);
create index if not exists recs_audit_co on public.recs_audit (co, at desc);
alter table public.recs_audit enable row level security;
drop policy if exists gl_audit_read on public.recs_audit;
-- Files 13 and 34 make this rule narrower (by record type, by branch). When this file is run again later, their rule is kept.
do $$ begin
  if to_regprocedure('public.gl_br_see(text,text,jsonb)') is not null and to_regprocedure('public.gl_br_user()') is not null then
    execute $p$ create policy gl_audit_read on public.recs_audit for select to authenticated
      using (gl_can_read_t(co, t) and (not (select gl_br_user())
             or ((old is null or gl_br_see(co, t, old -> 'data')) and (new is null or gl_br_see(co, t, new -> 'data'))))) $p$;
  elsif to_regprocedure('public.gl_can_read_t(text,text)') is not null then
    execute $p$ create policy gl_audit_read on public.recs_audit for select to authenticated using (gl_can_read_t(co, t)) $p$;
  else
    create policy gl_audit_read on public.recs_audit for select to authenticated using (gl_can_read(co));
  end if;
end $$;
revoke all on public.recs_audit from anon;
revoke insert, update, delete on public.recs_audit from authenticated;  -- only the trigger writes
grant select on public.recs_audit to authenticated;

create or replace function public.gl_recs_audit() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.co = new.co and old.t = new.t and (old.data - 'u') = (new.data - 'u') then return null; end if;
  insert into recs_audit (by_email, action, rec_id, co, t, old, new) values (
    nullif(gl_email(), ''),
    case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'changed' else 'deleted' end,
    case when tg_op = 'DELETE' then old.id else new.id end,
    case when tg_op = 'DELETE' then old.co else new.co end,
    case when tg_op = 'DELETE' then old.t else new.t end,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

drop trigger if exists gl_recs_audit on public.recs;
create trigger gl_recs_audit after insert or update or delete on public.recs
  for each row execute function public.gl_recs_audit();

commit;
