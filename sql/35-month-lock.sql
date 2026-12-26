-- Month lock: a closed month also covers its payroll when the month has 28, 29 or 30 days.
-- Before this, a payroll month was dated "-31", so closing up to 30 November left the November payslips open.
-- The same rule is in calc.js (monthLast, recDate). No table or data is changed. Safe to run again.

create or replace function public.gl_month_end(m text) returns text
  language sql immutable set search_path = public as $$
  select case when m ~ '^\d{4}-(0[1-9]|1[0-2])' and left(m, 4) <> '0000'
    then to_char(make_date(left(m, 4)::int, substr(m, 6, 2)::int, 1) + interval '1 month' - interval '1 day', 'YYYY-MM-DD')
    else left(m, 7) || '-31' end $$;

create or replace function public.gl_rec_date(t text, d jsonb) returns text
  language sql immutable set search_path = public as $$
  select case
    when t = 'stat' and coalesce(d->>'date','') <> '' then greatest(d->>'date', left(d->>'month', 7) || '-01')  -- EPF, SOCSO and tax payments: the day paid
    when t in ('pay','stat') then case when coalesce(d->>'month','') <> '' then gl_month_end(d->>'month') end
    when t = 'leave' then nullif(d->>'from', '')
    when t = 'claim' then coalesce(nullif(d->>'date', ''), nullif(d->>'from', ''))
    when t in ('cust','sup','staff','set','cp204','idate','mem') then null
    else nullif(d->>'date', '') end $$;

create or replace function public.gl_recs_guard() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  lk text; od text; nd text; op jsonb; np jsonb; i int;
  pay_keys text[] := array['pays','paidDate','paidMethod','paidRef','paidIn','inv','u',
                            'einvUuid','einvLong','einvStatus','einvErr','einvSubUid','einvAt'];  -- payments and LHDN results
  msg text;
begin
  -- The lock date itself: only admins may change it.
  if tg_op <> 'DELETE' and new.t = 'set' then
    if coalesce(new.data->>'lockdt', '') is distinct from
       coalesce(case when tg_op = 'UPDATE' then old.data->>'lockdt' end, '') and not (gl_is_admin() or gl_demo_owns(new.co)) then
      raise exception 'Only an admin can change the lock date';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' and old.t = 'set' then return old; end if;

  lk := gl_lock_of(case when tg_op = 'DELETE' then old.co else new.co end);
  if lk is null then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op <> 'INSERT' then od := gl_rec_date(old.t, old.data); end if;
  if tg_op <> 'DELETE' then nd := gl_rec_date(new.t, new.data); end if;
  if (od is null or od > lk) and (nd is null or nd > lk) then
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

revoke execute on function public.gl_month_end(text), public.gl_rec_date(text, jsonb) from public, anon, authenticated;
