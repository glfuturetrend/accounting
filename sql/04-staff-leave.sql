-- GL Accounting — staff leave link (leave.html)
-- Run after 01–03. Safe to run again.
--
-- Each staff member can get a private link (leave.html#k=<key>). The key is a long
-- random value kept on the staff record (data.leaveKey). With it, and only with it,
-- the page can read that one person's leave and apply for or withdraw their own
-- pending leave. It cannot see other staff, salaries or any other company data.
-- An admin or editor creates, shares and resets the link from Staff Leave.

create or replace function public.gl_staff_by_key(k text) returns public.recs
  language sql stable security definer set search_path = public as $$
  select r.* from recs r
  where length(coalesce(k, '')) >= 32 and r.t = 'staff' and r.data ->> 'leaveKey' = k
  limit 1
$$;
revoke all on function public.gl_staff_by_key(text) from public, anon, authenticated;

-- Read: the staff member, their company's public holidays and their leave records (this and last year).
create or replace function public.gl_staff_leave(k text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare s recs; st jsonb; y int := extract(year from (now() at time zone 'Asia/Kuala_Lumpur'))::int;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This leave link is not valid any more. Ask your employer for a new one.'; end if;
  st := s.data;
  return jsonb_build_object(
    'company', s.co,
    'today', to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD'),
    'staff', jsonb_build_object('name', st ->> 'name', 'join', st ->> 'join', 'confirm', st ->> 'confirm', 'resign', st ->> 'resign',
                                'tier', st ->> 'tier', 'al', st -> 'al', 'ml', st -> 'ml', 'cf', st -> 'cf'),
    'ph', coalesce((select x.data ->> 'ph' from recs x where x.co = s.co and x.t = 'set' limit 1), ''),
    'leave', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'staff', l.data ->> 'staff', 'type', l.data ->> 'type', 'from', l.data ->> 'from',
               'to', l.data ->> 'to', 'days', l.data -> 'days', 'status', l.data ->> 'status', 'reason', l.data ->> 'reason')
               order by l.data ->> 'from' desc)
      from recs l
      where l.co = s.co and l.t = 'leave' and l.data ->> 'staff' = st ->> 'name'
        and coalesce(l.data ->> 'from', '') >= (y - 1)::text), '[]'::jsonb));
end $$;

-- Apply: adds a Pending application for this staff member only.
create or replace function public.gl_staff_leave_apply(k text, ltype text, dfrom date, dto date, days numeric, reason text)
  returns text language plpgsql volatile security definer set search_path = public as $$
declare s recs; nid text; today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This leave link is not valid any more. Ask your employer for a new one.'; end if;
  if coalesce(s.data ->> 'resign', '') <> '' and (s.data ->> 'resign') < today::text then raise exception 'You have left the company, so leave cannot be applied here.'; end if;
  if ltype not in ('Annual','Medical','Hospitalisation','Maternity','Paternity','Unpaid','Emergency','Other') then raise exception 'Choose a leave type.'; end if;
  if dfrom is null or dto is null or dto < dfrom then raise exception 'Check the dates.'; end if;
  if dfrom < today - 90 or dto > today + 366 or dto - dfrom > 120 then raise exception 'Dates must be within the last 90 days and the next year.'; end if;
  if days is null or days <= 0 or days > 121 then raise exception 'Those dates have no working days.'; end if;
  if (select count(*) from recs l where l.co = s.co and l.t = 'leave' and l.data ->> 'staff' = s.data ->> 'name'
        and l.data ->> 'status' = 'Pending') >= 10 then
    raise exception 'You already have 10 applications waiting. Ask your employer to approve them first.'; end if;
  if exists (select 1 from recs l where l.co = s.co and l.t = 'leave' and l.data ->> 'staff' = s.data ->> 'name'
        and l.data ->> 'status' in ('Pending','Approved') and (l.data ->> 'from') <= dto::text and (l.data ->> 'to') >= dfrom::text) then
    raise exception 'You already have leave on some of these days.'; end if;
  nid := 'lv-' || replace(gen_random_uuid()::text, '-', '');
  insert into recs (id, co, t, data) values (nid, s.co, 'leave', jsonb_build_object(
    'id', nid, 'co', s.co, 't', 'leave', 'staff', s.data ->> 'name', 'type', ltype, 'from', dfrom::text, 'to', dto::text,
    'days', round(days * 2) / 2, 'status', 'Pending', 'reason', left(coalesce(reason, ''), 500), 'via', 'Staff link',
    'u', (extract(epoch from now()) * 1000)::bigint));
  return nid;
end $$;

-- Withdraw: only this person's own Pending application.
create or replace function public.gl_staff_leave_cancel(k text, lid text) returns boolean
  language plpgsql volatile security definer set search_path = public as $$
declare s recs;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This leave link is not valid any more. Ask your employer for a new one.'; end if;
  delete from recs l where l.id = lid and l.co = s.co and l.t = 'leave' and l.data ->> 'staff' = s.data ->> 'name' and l.data ->> 'status' = 'Pending';
  if not found then raise exception 'Only applications still waiting for approval can be withdrawn.'; end if;
  return true;
end $$;

revoke all on function public.gl_staff_leave(text), public.gl_staff_leave_apply(text, text, date, date, numeric, text),
  public.gl_staff_leave_cancel(text, text) from public;
grant execute on function public.gl_staff_leave(text), public.gl_staff_leave_apply(text, text, date, date, numeric, text),
  public.gl_staff_leave_cancel(text, text) to anon, authenticated;
