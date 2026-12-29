-- 41. Director claim link: the staff claim page (claim.html, 29-staff-claims.sql) also opens with a director's link.
--  * A director is not on the Staff page, so the link is a small record of its own: t 'dir', data.name and data.key (a long random value).
--    Only log-ins that may change the company's records can read it. Clerk, view-only and one-branch log-ins cannot, and neither can they see it in the change history.
--  * A director sees only the claims under their own name, and can send, withdraw or add a receipt exactly like a staff member.
--  * The key opens claims only. The leave and clock-in pages keep using gl_staff_by_key, which knows staff only.
--  * Names are compared like the Claims page does it: capitals and extra spaces make no difference ("Tan  Ah Kau" = "TAN AH KAU").
--  * The page adds up whole months, so the claims start at the first day of a month.
-- No table and no saved record is changed. Run after 29 and 40 (this file has the newer gl_can_read_t). Safe to run again.

create or replace function public.gl_can_read_t(c text, t text) returns boolean
  language sql stable security definer set search_path = public as $$
  select gl_can_read(c) and (gl_admin_on(c) or gl_demo_owns(c)
       or case when t = 'txr' then gl_role(c) in ('editor', 'viewer') and exists
                 (select 1 from firm_staff s where lower(s.email) = gl_email() and s.role in ('owner', 'accountant'))
               when t = 'dir' then gl_can_edit(c)
               else gl_role(c) <> 'clerk'
                 or t = any (array['set','cust','sale','quo','cn','dn','appt','mem','tdo','pur','sup','ptc','exp']) end) $$;

create or replace function public.gl_name_key(x text) returns text
  language sql immutable set search_path = public as $$ select upper(regexp_replace(btrim(coalesce(x, '')), '\s+', ' ', 'g')) $$;

create or replace function public.gl_claim_by_key(k text) returns public.recs
  language sql stable security definer set search_path = public as $$
  select r.* from recs r
  where length(coalesce(k, '')) >= 32
    and ((r.t = 'staff' and r.data ->> 'leaveKey' = k)
      or (r.t = 'dir' and r.data ->> 'key' = k and coalesce(r.data ->> 'name', '') <> ''))
  order by r.t desc
  limit 1
$$;
revoke all on function public.gl_claim_by_key(text) from public, anon, authenticated;

create or replace function public.gl_staff_claim(k text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare s recs; st jsonb; sx jsonb;
begin
  s := gl_claim_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  st := s.data;
  select x.data into sx from recs x where x.co = s.co and x.t = 'set' limit 1;
  return jsonb_build_object(
    'company', s.co,
    'dir', s.t = 'dir',
    'today', to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD'),
    'lock', coalesce(sx ->> 'lockdt', ''),
    'staff', jsonb_build_object('name', st ->> 'name', 'resign', st ->> 'resign'),
    'types', coalesce((select jsonb_agg(t ->> 'n') from jsonb_array_elements(case when jsonb_typeof(sx -> 'clp' -> 'types') = 'array' then sx -> 'clp' -> 'types' else '[]'::jsonb end) t), '[]'::jsonb),
    'claims', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'date', c.data ->> 'date', 'type', c.data ->> 'type', 'desc', c.data ->> 'desc',
               'amt', c.data -> 'amt', 'status', c.data ->> 'status', 'paidIn', c.data ->> 'paidIn', 'paidDate', c.data ->> 'paidDate',
               'via', c.data ->> 'via', 'doc', c.data -> 'att' ->> 'name') order by c.data ->> 'date' desc)
      from recs c
      where c.co = s.co and c.t = 'claim' and gl_name_key(c.data ->> 'staff') = gl_name_key(st ->> 'name')
        and coalesce(c.data ->> 'date', '') >= to_char(date_trunc('month', (now() at time zone 'Asia/Kuala_Lumpur') - interval '400 days'), 'YYYY-MM-DD')), '[]'::jsonb));
end $$;

create or replace function public.gl_staff_claim_apply(k text, cdate date, ctype text, descr text, amt numeric) returns text
  language plpgsql security definer set search_path = public as $$
declare s recs; sx jsonb; nid text; today date := (now() at time zone 'Asia/Kuala_Lumpur')::date; ok_types text[]; boss text;
begin
  s := gl_claim_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  boss := case when s.t = 'dir' then 'the office' else 'your employer' end;
  if coalesce(s.data ->> 'resign', '') <> '' and (s.data ->> 'resign') < (today - 60)::text then raise exception 'You have left the company, so claims cannot be sent here.'; end if;
  select x.data into sx from recs x where x.co = s.co and x.t = 'set' limit 1;
  select array_agg(t ->> 'n') into ok_types from jsonb_array_elements(case when jsonb_typeof(sx -> 'clp' -> 'types') = 'array' then sx -> 'clp' -> 'types' else '[]'::jsonb end) t;
  if ok_types is null or cardinality(ok_types) = 0 then
    ok_types := array['Medical','Dental','Optical','Safety shoes','Accommodation','Travel / mileage','Parking & toll','Meals','Phone & internet','Materials & supplies','Entertainment','Others'];
  end if;
  if ctype is null or not (ctype = any(ok_types)) then raise exception 'Choose a claim type.'; end if;
  if cdate is null or cdate > today or cdate < today - 180 then raise exception 'The receipt date must be within the last 6 months.'; end if;
  if coalesce(sx ->> 'lockdt', '') ~ '^\d{4}-\d{2}-\d{2}$' and cdate::text <= sx ->> 'lockdt' then
    raise exception 'That month is closed in the books. Use a later date or ask %.', boss; end if;
  if amt is null or amt <= 0 or amt > 50000 then raise exception 'Enter the amount.'; end if;
  if (select count(*) from recs c where c.co = s.co and c.t = 'claim' and gl_name_key(c.data ->> 'staff') = gl_name_key(s.data ->> 'name')
        and c.data ->> 'status' = 'Pending') >= 40 then
    raise exception 'You already have 40 claims waiting. Ask % to approve them first.', boss; end if;
  nid := 'cl-' || replace(gen_random_uuid()::text, '-', '');
  insert into recs (id, co, t, data) values (nid, s.co, 'claim', jsonb_build_object(
    'id', nid, 'co', s.co, 't', 'claim', 'staff', s.data ->> 'name', 'date', cdate::text, 'type', ctype,
    'amt', round(amt, 2), 'status', 'Pending', 'desc', left(coalesce(descr, ''), 500), 'via', case when s.t = 'dir' then 'Director link' else 'Staff link' end,
    'u', (extract(epoch from now()) * 1000)::bigint));
  return nid;
end $$;

create or replace function public.gl_staff_claim_cancel(k text, cid text) returns boolean
  language plpgsql security definer set search_path = public as $$
declare s recs;
begin
  s := gl_claim_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  delete from recs c where c.id = cid and c.co = s.co and c.t = 'claim' and gl_name_key(c.data ->> 'staff') = gl_name_key(s.data ->> 'name') and c.data ->> 'status' = 'Pending' and c.data ->> 'via' in ('Staff link', 'Director link');
  if not found then raise exception 'Only claims you sent here and still waiting for approval can be withdrawn.'; end if;
  return true;
end $$;

create or replace function public.gl_claim_doc_ok(p text) returns boolean
  language sql stable security definer set search_path = public, storage as $$
  select p ~ '^[^/]+/cl-[0-9a-f]{32}/rc-[a-z0-9]{8,40}\.(jpg|jpeg|png|pdf)$'
     and exists (select 1 from public.recs c
                  where c.id = split_part(p, '/', 2) and c.co = split_part(p, '/', 1) and c.t = 'claim'
                    and c.data ->> 'via' in ('Staff link', 'Director link') and c.data ->> 'status' = 'Pending')
     and (select count(*) from storage.objects o
           where o.bucket_id = 'receipts' and o.name like split_part(p, '/', 1) || '/' || split_part(p, '/', 2) || '/%') < 5
$$;

create or replace function public.gl_staff_claim_doc(k text, cid text, p text, fname text, ftype text, fsize bigint) returns boolean
  language plpgsql security definer set search_path = public, storage as $$
declare s recs; c recs;
begin
  s := gl_claim_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  select * into c from public.recs where id = cid and co = s.co and t = 'claim' and gl_name_key(data ->> 'staff') = gl_name_key(s.data ->> 'name');
  if c.id is null then raise exception 'Claim not found.'; end if;
  if c.data ->> 'status' <> 'Pending' then raise exception 'A receipt can only be added to a claim still waiting for approval.'; end if;
  if split_part(p, '/', 1) <> s.co or split_part(p, '/', 2) <> cid
     or not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = p) then
    raise exception 'The file was not uploaded. Please try again.'; end if;
  update public.recs set data = data || jsonb_build_object(
      'att', jsonb_build_object('path', p, 'name', left(coalesce(fname, 'receipt'), 120), 'type', left(coalesce(ftype, ''), 60), 'size', fsize),
      'prevAtt', coalesce(data -> 'prevAtt', '[]'::jsonb) || case when data ? 'att' and jsonb_typeof(data -> 'att') = 'object' then jsonb_build_array(data -> 'att') else '[]'::jsonb end,
      'u', (extract(epoch from now()) * 1000)::bigint)
   where id = cid;
  return true;
end $$;
