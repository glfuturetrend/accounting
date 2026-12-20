-- OMNIME ACCOUNTING — delivery portal (delivery.html) for drivers and customers.
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
--
-- Office staff sign in with their normal log-in; nothing here changes what they can see.
-- Drivers: each driver gets a private link (delivery.html#k=<key>). The key is a long random value kept in the
--   company settings (data.dvDrivers = [{name, key}]), set by the accountant in the delivery portal.
--   With it, and only with it, the page reads that driver's own deliveries and marks them
--   "Out for delivery", "Delivered" (with who received) or "Failed — reschedule". Nothing else.
-- Customers: each delivery order can get a tracking link (delivery.html#t=<token>), kept on the DO (data.dtok).
--   It shows the DO number, items (no prices), delivery date, time and status. Nothing else.
-- Every driver update is added to the DO's history; the existing change history (recs_audit) also records it.

begin;

-- Which company and driver a key belongs to (internal; nobody calls it directly).
create or replace function public.gl_dv_driver_of(k text) returns table(co text, name text)
  language sql stable security definer set search_path = public as $$
  select r.co, d ->> 'name'
  from recs r, jsonb_array_elements(case when jsonb_typeof(r.data -> 'dvDrivers') = 'array' then r.data -> 'dvDrivers' else '[]'::jsonb end) d
  where length(coalesce(k, '')) >= 32 and r.t = 'set' and d ->> 'key' = k
  limit 1
$$;
revoke all on function public.gl_dv_driver_of(text) from public, anon, authenticated;

-- Items of a DO without prices.
create or replace function public.gl_dv_items(d jsonb) returns jsonb
  language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('desc', i ->> 'desc', 'qty', i -> 'qty', 'unit', i ->> 'unit')), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(d -> 'items') = 'array' then d -> 'items' else '[]'::jsonb end) i
  where coalesce(i ->> 'desc', '') <> ''
$$;
revoke all on function public.gl_dv_items(jsonb) from public, anon, authenticated;

-- Driver: their deliveries (not cancelled, scheduled; delivered ones for 3 days).
create or replace function public.gl_dv_driver(k text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare c text; n text; td date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  select x.co, x.name into c, n from gl_dv_driver_of(k) x;
  if c is null then raise exception 'This driver link is not valid any more. Ask the office for a new one.'; end if;
  return jsonb_build_object('company', c, 'driver', n, 'today', td::text, 'trips', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'no', r.data ->> 'no', 'cust', r.data ->> 'cust',
             'addr', coalesce(nullif(r.data ->> 'addr', ''), (select cu.data ->> 'addr' from recs cu where cu.co = c and cu.t = 'cust' and cu.data ->> 'name' = r.data ->> 'cust' limit 1)),
             'contact', coalesce(nullif(r.data ->> 'contact', ''), (select cu.data ->> 'phone' from recs cu where cu.co = c and cu.t = 'cust' and cu.data ->> 'name' = r.data ->> 'cust' limit 1)),
             'items', gl_dv_items(r.data), 'note', r.data ->> 'note',
             'dsched', r.data ->> 'dsched', 'dtime', r.data ->> 'dtime', 'dveh', r.data ->> 'dveh',
             'dstat', coalesce(nullif(r.data ->> 'dstat', ''), 'Scheduled'), 'drecv', r.data ->> 'drecv', 'ddone', r.data ->> 'ddone')
           order by r.data ->> 'dsched', r.data ->> 'dtime')
    from recs r
    where r.co = c and r.t = 'tdo' and r.data ->> 'ddriver' = n
      and coalesce(r.data ->> 'status', '') <> 'Cancelled' and coalesce(r.data ->> 'dsched', '') <> ''
      and (coalesce(r.data ->> 'dstat', '') <> 'Delivered' or coalesce(r.data ->> 'ddone', '') >= (td - 3)::text)), '[]'::jsonb));
end $$;

-- Driver: update the status of one of their own deliveries.
create or replace function public.gl_dv_driver_update(k text, rid text, st text, recv text, note text) returns text
  language plpgsql volatile security definer set search_path = public as $$
declare c text; n text; r recs; d jsonb; m text;
        at text := to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD HH24:MI');
begin
  select x.co, x.name into c, n from gl_dv_driver_of(k) x;
  if c is null then raise exception 'This driver link is not valid any more. Ask the office for a new one.'; end if;
  select * into r from recs where id = rid and co = c and t = 'tdo' and data ->> 'ddriver' = n for update;
  if r.id is null then raise exception 'This delivery is not assigned to you.'; end if;
  if coalesce(r.data ->> 'status', '') = 'Cancelled' then raise exception 'This delivery order was cancelled.'; end if;
  if st is null or st not in ('Out for delivery', 'Delivered', 'Failed — reschedule') then raise exception 'Choose a status.'; end if;
  recv := left(btrim(coalesce(recv, '')), 120); note := left(btrim(coalesce(note, '')), 300);
  if st = 'Delivered' and recv = '' then raise exception 'Key in who received the goods.'; end if;
  if st = 'Failed — reschedule' and note = '' then raise exception 'Say why it could not be delivered.'; end if;
  d := r.data || jsonb_build_object('dstat', st, 'u', (extract(epoch from now()) * 1000)::bigint);
  if st = 'Delivered' then d := d || jsonb_build_object('drecv', recv, 'ddone', at); end if;
  m := 'status ' || st || case when st = 'Delivered' then ' · received by ' || recv else '' end || case when note <> '' then ' · note: ' || note else '' end;
  d := jsonb_set(d, '{dlog}', (case when jsonb_typeof(r.data -> 'dlog') = 'array' then r.data -> 'dlog' else '[]'::jsonb end)
                              || jsonb_build_array(jsonb_build_object('at', at, 'by', 'Driver ' || n, 'msg', m)));
  if coalesce(r.data ->> 'dstat', '') is distinct from st then
    d := jsonb_set(d, '{dhist}', (case when jsonb_typeof(r.data -> 'dhist') = 'array' then r.data -> 'dhist' else '[]'::jsonb end)
                                 || jsonb_build_array(jsonb_build_object('at', at, 'st', st)));
  end if;
  update recs set data = d where id = r.id;
  return st;
end $$;

-- Customer: one delivery order by its tracking token (no prices, no internal notes).
create or replace function public.gl_dv_track(tk text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'company', r.co, 'no', r.data ->> 'no', 'cust', r.data ->> 'cust', 'date', r.data ->> 'date', 'items', gl_dv_items(r.data),
    'dsched', r.data ->> 'dsched', 'dtime', r.data ->> 'dtime',
    'dstat', case when coalesce(r.data ->> 'status', '') = 'Cancelled' then 'Cancelled'
                  else coalesce(nullif(r.data ->> 'dstat', ''), case when coalesce(r.data ->> 'dsched', '') <> '' then 'Scheduled' else 'To schedule' end) end,
    'ddone', r.data ->> 'ddone', 'drecv', r.data ->> 'drecv',
    'hist', case when jsonb_typeof(r.data -> 'dhist') = 'array' then r.data -> 'dhist' else '[]'::jsonb end)
  from recs r
  where length(coalesce(tk, '')) >= 32 and r.t = 'tdo' and r.data ->> 'dtok' = tk
  limit 1
$$;

revoke all on function public.gl_dv_driver(text), public.gl_dv_driver_update(text, text, text, text, text), public.gl_dv_track(text) from public;
grant execute on function public.gl_dv_driver(text), public.gl_dv_driver_update(text, text, text, text, text), public.gl_dv_track(text) to anon, authenticated;

commit;
