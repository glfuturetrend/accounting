-- OMNIME ACCOUNTING — staff clock-in / clock-out link (clock.html)
-- Run after 04-staff-leave.sql and 06-file-safety.sql. Safe to run again.
--
-- Each staff member uses the same private key as their leave link (staff data.leaveKey):
-- clock.html#k=<key>. With it, and only with it, the page can:
--   * read that one person's name, today's clock-in / clock-out and the company's clock-in rule,
--   * clock in or out once each per day. The time is the server's Malaysia time (not the phone's),
--     the phone's GPS position is kept, and a selfie must have been uploaded first.
-- It cannot see other staff, salaries or any other company data, and it cannot change or delete anything.
-- If the company chose "only at our sites", a clock-in further than the allowed distance is refused.
--
-- Photos: the page (not signed in) may only ADD a file, never read, replace or delete one, and only
-- as "<company>/clk-<staff id>/<YYYY-MM-DD>-in|out-<random>.jpg" for today, for a staff member whose
-- link is switched on, at most 4 files per staff per day. Only people with access to the company can open them.

-- The company's rule: data.clk on the settings record, e.g. {"mode":"site","sites":[{"name":"HQ","lat":3.1,"lng":101.6,"r":200}]}
create or replace function public.gl_clock_dist(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
  language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2)
         + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

create or replace function public.gl_clock_photo_ok(p text) returns boolean
  language sql stable security definer set search_path = public, storage as $$
  select p ~ '^[^/]+/clk-[A-Za-z0-9_-]{6,80}/[0-9]{4}-[0-9]{2}-[0-9]{2}-(in|out)-[a-z0-9]{8,40}\.jpg$'
     and left(split_part(p, '/', 3), 10) = to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD')
     and exists (select 1 from public.recs s
                  where s.co = split_part(p, '/', 1) and s.t = 'staff'
                    and 'clk-' || s.id = split_part(p, '/', 2)
                    and length(coalesce(s.data ->> 'leaveKey', '')) >= 32)
     and (select count(*) from storage.objects o
           where o.bucket_id = 'receipts' and o.name like split_part(p, '/', 1) || '/' || split_part(p, '/', 2) || '/' || left(split_part(p, '/', 3), 10) || '-%') < 4
$$;
revoke all on function public.gl_clock_photo_ok(text) from public;
grant execute on function public.gl_clock_photo_ok(text) to anon, authenticated;

drop policy if exists gl_files_staff_clock on storage.objects;
create policy gl_files_staff_clock on storage.objects for insert to anon
  with check (bucket_id = 'receipts' and public.gl_clock_photo_ok(name));

-- Read: who, today's record and the company's rule.
create or replace function public.gl_staff_clock(k text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare s recs; d text := to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD'); a jsonb; clk jsonb;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This link is not valid any more. Ask your employer for a new one.'; end if;
  select x.data into a from recs x where x.co = s.co and x.t = 'att' and x.data ->> 'staff' = s.data ->> 'name' and x.data ->> 'date' = d limit 1;
  clk := coalesce((select x.data -> 'clk' from recs x where x.co = s.co and x.t = 'set' limit 1), '{}'::jsonb);
  return jsonb_build_object('company', s.co, 'staff', s.data ->> 'name', 'sid', s.id, 'today', d,
    'now', to_char(now() at time zone 'Asia/Kuala_Lumpur', 'HH24:MI'),
    'in', a ->> 'in', 'out', a ->> 'out',
    'mode', coalesce(clk ->> 'mode', 'any'),
    'sites', coalesce((select jsonb_agg(jsonb_build_object('name', z ->> 'name', 'r', z -> 'r')) from jsonb_array_elements(coalesce(clk -> 'sites', '[]'::jsonb)) z), '[]'::jsonb));
end $$;

-- Clock in or out. kind: 'in' | 'out'. Position from the phone; photo path already uploaded.
create or replace function public.gl_staff_clock_punch(k text, kind text, lat float8, lng float8, acc float8, photo text)
  returns jsonb language plpgsql volatile security definer set search_path = public, storage as $$
declare s recs; d text := to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD');
  hm text := to_char(now() at time zone 'Asia/Kuala_Lumpur', 'HH24:MI'); a recs; clk jsonb; site text := ''; best float8; z jsonb; dist float8; nid text;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This link is not valid any more. Ask your employer for a new one.'; end if;
  if coalesce(s.data ->> 'resign', '') <> '' and (s.data ->> 'resign') < d then raise exception 'You have left the company.'; end if;
  if kind not in ('in', 'out') then raise exception 'Choose clock in or clock out.'; end if;
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then raise exception 'Your location is needed. Allow location for this page and try again.'; end if;
  if photo is null or split_part(photo, '/', 1) <> s.co or split_part(photo, '/', 2) <> 'clk-' || s.id
     or left(split_part(photo, '/', 3), 10) <> d or split_part(split_part(photo, '/', 3), '-', 4) <> kind
     or not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = photo) then
    raise exception 'The photo was not uploaded. Please take the photo again.'; end if;
  clk := coalesce((select x.data -> 'clk' from recs x where x.co = s.co and x.t = 'set' limit 1), '{}'::jsonb);
  for z in select * from jsonb_array_elements(coalesce(clk -> 'sites', '[]'::jsonb)) loop
    if (z ->> 'lat') is null or (z ->> 'lng') is null then continue; end if;
    dist := gl_clock_dist(lat, lng, (z ->> 'lat')::float8, (z ->> 'lng')::float8);
    if best is null or dist < best then best := dist; site := case when dist <= coalesce((z ->> 'r')::float8, 200) + least(coalesce(acc, 0), 100) then z ->> 'name' else '' end; end if;
  end loop;
  if coalesce(clk ->> 'mode', 'any') = 'site' and site = '' then
    raise exception 'You are not at a work site (nearest is % m away). Move closer and try again.', coalesce(round(best)::text, '?'); end if;
  select * into a from recs x where x.co = s.co and x.t = 'att' and x.data ->> 'staff' = s.data ->> 'name' and x.data ->> 'date' = d limit 1 for update;
  if kind = 'in' then
    if a.id is not null and coalesce(a.data ->> 'in', '') <> '' then raise exception 'You already clocked in today at %.', a.data ->> 'in'; end if;
    if a.id is null then
      nid := 'at-' || replace(gen_random_uuid()::text, '-', '');
      insert into recs (id, co, t, data) values (nid, s.co, 'att', jsonb_build_object('id', nid, 'co', s.co, 't', 'att', 'staff', s.data ->> 'name', 'date', d,
        'in', hm, 'out', '', 'via', 'Clock link', 'clkIn', jsonb_build_object('lat', lat, 'lng', lng, 'acc', acc, 'photo', photo, 'site', site, 'at', now()),
        'u', (extract(epoch from now()) * 1000)::bigint));
    else
      update recs set data = data || jsonb_build_object('in', hm, 'via', 'Clock link', 'clkIn', jsonb_build_object('lat', lat, 'lng', lng, 'acc', acc, 'photo', photo, 'site', site, 'at', now()),
        'u', (extract(epoch from now()) * 1000)::bigint) where id = a.id;
    end if;
  else
    if a.id is null or coalesce(a.data ->> 'in', '') = '' then raise exception 'Clock in first.'; end if;
    if coalesce(a.data ->> 'out', '') <> '' and a.data -> 'clkOut' is not null then raise exception 'You already clocked out today at %.', a.data ->> 'out'; end if;
    update recs set data = data || jsonb_build_object('out', hm, 'clkOut', jsonb_build_object('lat', lat, 'lng', lng, 'acc', acc, 'photo', photo, 'site', site, 'at', now()),
      'u', (extract(epoch from now()) * 1000)::bigint) where id = a.id;
  end if;
  return jsonb_build_object('kind', kind, 'time', hm, 'site', site);
end $$;

revoke all on function public.gl_staff_clock(text), public.gl_staff_clock_punch(text, text, float8, float8, float8, text) from public;
grant execute on function public.gl_staff_clock(text), public.gl_staff_clock_punch(text, text, float8, float8, float8, text) to anon, authenticated;
