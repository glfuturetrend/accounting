-- GL Accounting — staff can attach a supporting document (MC, hospital letter) to their
-- Medical / Hospitalisation leave through their personal leave link.
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
-- Needs 01-security.sql and 04-staff-leave.sql first.
--
-- How it stays safe:
--  * The staff page (not signed in) may only ADD a file, never read, replace or delete one.
--  * A file may only go into the folder "<company>/<leave id>/" of a Pending Medical or
--    Hospitalisation application that was made through a staff leave link, with a name like
--    "mc-<random>.jpg|png|pdf", and at most 5 files per application.
--    Leave ids are random and only known to that staff member and the company.
--  * Linking the file to the application needs the staff member's own leave key.
--  * Only people with access to the company (and admins) can open the files.

create or replace function public.gl_leave_doc_ok(p text) returns boolean
  language sql stable security definer set search_path = public, storage as $$
  select p ~ '^[^/]+/lv-[0-9a-f]{32}/mc-[a-z0-9]{8,40}\.(jpg|jpeg|png|pdf)$'
     and exists (select 1 from public.recs l
                  where l.id = split_part(p, '/', 2) and l.co = split_part(p, '/', 1) and l.t = 'leave'
                    and l.data ->> 'via' = 'Staff link' and l.data ->> 'status' = 'Pending'
                    and l.data ->> 'type' in ('Medical', 'Hospitalisation'))
     and (select count(*) from storage.objects o
           where o.bucket_id = 'receipts' and o.name like split_part(p, '/', 1) || '/' || split_part(p, '/', 2) || '/%') < 5
$$;
revoke all on function public.gl_leave_doc_ok(text) from public;
grant execute on function public.gl_leave_doc_ok(text) to anon, authenticated;

drop policy if exists gl_files_staff_doc on storage.objects;
create policy gl_files_staff_doc on storage.objects for insert to anon
  with check (bucket_id = 'receipts' and public.gl_leave_doc_ok(name));

-- Link an uploaded file to the staff member's own application.
create or replace function public.gl_staff_leave_doc(k text, lid text, p text, fname text, ftype text, fsize bigint)
  returns boolean language plpgsql volatile security definer set search_path = public, storage as $$
declare s recs; l recs;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This leave link is not valid any more. Ask your employer for a new one.'; end if;
  select * into l from public.recs where id = lid and co = s.co and t = 'leave' and data ->> 'staff' = s.data ->> 'name';
  if l.id is null then raise exception 'Application not found.'; end if;
  if l.data ->> 'status' <> 'Pending' or l.data ->> 'type' not in ('Medical', 'Hospitalisation') then
    raise exception 'A document can only be added to a Medical or Hospitalisation application that is still waiting for approval.'; end if;
  if split_part(p, '/', 1) <> s.co or split_part(p, '/', 2) <> lid
     or not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = p) then
    raise exception 'The file was not uploaded. Please try again.'; end if;
  update public.recs set data = data || jsonb_build_object(
      'att', jsonb_build_object('path', p, 'name', left(coalesce(fname, 'document'), 120), 'type', left(coalesce(ftype, ''), 60), 'size', fsize),
      'prevAtt', coalesce(data -> 'prevAtt', '[]'::jsonb) || case when data ? 'att' and jsonb_typeof(data -> 'att') = 'object' then jsonb_build_array(data -> 'att') else '[]'::jsonb end,
      'u', (extract(epoch from now()) * 1000)::bigint)
   where id = lid;
  return true;
end $$;
revoke all on function public.gl_staff_leave_doc(text, text, text, text, text, bigint) from public;
grant execute on function public.gl_staff_leave_doc(text, text, text, text, text, bigint) to anon, authenticated;

-- The staff page shows which applications already have a document.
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
    'leave', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'staff', l.data ->> 'staff', 'type', l.data ->> 'type', 'from', l.data ->> 'from',
               'to', l.data ->> 'to', 'days', l.data -> 'days', 'status', l.data ->> 'status', 'reason', l.data ->> 'reason',
               'via', l.data ->> 'via', 'doc', l.data -> 'att' ->> 'name')
               order by l.data ->> 'from' desc)
      from recs l
      where l.co = s.co and l.t = 'leave' and l.data ->> 'staff' = st ->> 'name'
        and coalesce(l.data ->> 'from', '') >= '2026'), '[]'::jsonb));  -- from 2026, so the carried-forward days can be worked out year by year
end $$;

select policyname, cmd, roles from pg_policies where schemaname = 'storage' and tablename = 'objects' order by policyname;
