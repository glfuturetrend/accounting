-- GL Accounting — staff leave link: use the company's own leave policy (Staff leave page → Leave policy): leave scales,
-- when annual leave starts, the carry-forward cap and Saturdays. Run in Supabase: SQL Editor → New query → paste this whole
-- file → Run. Safe to run more than once. Needs 04-staff-leave.sql, 09-leave-docs.sql and 12-leave-carry-forward.sql first.

begin;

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
                                'tier', st ->> 'tier', 'al', st -> 'al', 'ml', st -> 'ml', 'cf', st -> 'cf', 'cfy', st -> 'cfy'),
    'ph', coalesce((select x.data ->> 'ph' from recs x where x.co = s.co and x.t = 'set' limit 1), ''),
    'lv', (select x.data -> 'lv' from recs x where x.co = s.co and x.t = 'set' limit 1),
    'leave', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'staff', l.data ->> 'staff', 'type', l.data ->> 'type', 'from', l.data ->> 'from',
               'to', l.data ->> 'to', 'days', l.data -> 'days', 'status', l.data ->> 'status', 'reason', l.data ->> 'reason',
               'via', l.data ->> 'via', 'doc', l.data -> 'att' ->> 'name')
               order by l.data ->> 'from' desc)
      from recs l
      where l.co = s.co and l.t = 'leave' and l.data ->> 'staff' = st ->> 'name'
        and coalesce(l.data ->> 'from', '') >= '2026'), '[]'::jsonb));  -- from 2026, so the carried-forward days can be worked out year by year
end $$;


revoke all on function public.gl_staff_leave(text) from public;
grant execute on function public.gl_staff_leave(text) to anon, authenticated;

commit;
