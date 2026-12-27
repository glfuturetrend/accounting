-- Month lock: money that moved in a closed month on an invoice, bill, payslip or claim of a later month (a deposit, a salary or EPF paid early).
-- The books count it from the day it was paid, so in a closed month it can no longer be added, changed or removed.
-- Also: the app saves with "insert ... on conflict update". New records are now checked after the insert, so a save of an existing
-- record is only checked by the update step, which knows the old record; before, a later payment on an invoice of a closed month was refused although the app allows it.
-- The same rule is in calc.js (recDate, lockedPays) and index.html (lockErr). No table or data is changed. Safe to run again.

create or replace function public.gl_rec_date(t text, d jsonb) returns text
  language sql immutable set search_path = public as $$
  select case
    when t = 'stat' and coalesce(d->>'date','') <> '' then d->>'date'  -- EPF, SOCSO and tax payments: the day paid
    when t in ('pay','stat') then case when coalesce(d->>'month','') <> '' then gl_month_end(d->>'month') end
    when t = 'leave' then nullif(d->>'from', '')
    when t = 'claim' then coalesce(nullif(d->>'date', ''), nullif(d->>'from', ''))
    when t in ('cust','sup','staff','set','cp204','idate','mem') then null
    else nullif(d->>'date', '') end $$;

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
      where e.key = any (array['k','d','a','fa','m','bk','fac','fd','who','rf','ct','rel','ac','off']) and e.value not in ('null'::jsonb, '""'::jsonb)) as v from p)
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
    if op->i is distinct from np->i then raise exception '%', msg; end if;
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

revoke execute on function public.gl_rec_date(text, jsonb), public.gl_locked_pays(text, jsonb, text), public.gl_recs_guard() from public, anon, authenticated;

-- New records are checked after the insert, so "insert ... on conflict update" (how the app saves) on an existing record is only checked by the update step.
create or replace trigger gl_recs_guard before update or delete on public.recs
  for each row execute function public.gl_recs_guard();
create or replace trigger gl_recs_guard_new after insert on public.recs
  for each row execute function public.gl_recs_guard();
