-- 29. Staff claim link (claim.html): each staff member submits their own claims with a receipt.
--  * Uses the staff member's private leave key (the same key as the leave and clock-in links).
--  * A staff member sees only their own claims, can submit a new claim (arrives as Pending),
--    withdraw one still Pending, and attach a receipt photo / PDF to a Pending one.
--  * Receipts go to receipts/<company>/cl-<32 hex>/rc-<random>.jpg|png|pdf, at most 5 per claim.

create or replace function public.gl_staff_claim(k text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare s recs; st jsonb; sx jsonb;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  st := s.data;
  select x.data into sx from recs x where x.co = s.co and x.t = 'set' limit 1;
  return jsonb_build_object(
    'company', s.co,
    'today', to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD'),
    'lock', coalesce(sx ->> 'lockdt', ''),
    'staff', jsonb_build_object('name', st ->> 'name', 'resign', st ->> 'resign'),
    'types', coalesce((select jsonb_agg(t ->> 'n') from jsonb_array_elements(case when jsonb_typeof(sx -> 'clp' -> 'types') = 'array' then sx -> 'clp' -> 'types' else '[]'::jsonb end) t), '[]'::jsonb),
    'claims', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'date', c.data ->> 'date', 'type', c.data ->> 'type', 'desc', c.data ->> 'desc',
               'amt', c.data -> 'amt', 'status', c.data ->> 'status', 'paidIn', c.data ->> 'paidIn', 'paidDate', c.data ->> 'paidDate',
               'via', c.data ->> 'via', 'doc', c.data -> 'att' ->> 'name') order by c.data ->> 'date' desc)
      from recs c
      where c.co = s.co and c.t = 'claim' and c.data ->> 'staff' = st ->> 'name'
        and coalesce(c.data ->> 'date', '') >= to_char((now() at time zone 'Asia/Kuala_Lumpur') - interval '400 days', 'YYYY-MM-DD')), '[]'::jsonb));
end $$;

create or replace function public.gl_staff_claim_apply(k text, cdate date, ctype text, descr text, amt numeric) returns text
  language plpgsql security definer set search_path = public as $$
declare s recs; sx jsonb; nid text; today date := (now() at time zone 'Asia/Kuala_Lumpur')::date; ok_types text[];
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  if coalesce(s.data ->> 'resign', '') <> '' and (s.data ->> 'resign') < (today - 60)::text then raise exception 'You have left the company, so claims cannot be sent here.'; end if;
  select x.data into sx from recs x where x.co = s.co and x.t = 'set' limit 1;
  select array_agg(t ->> 'n') into ok_types from jsonb_array_elements(case when jsonb_typeof(sx -> 'clp' -> 'types') = 'array' then sx -> 'clp' -> 'types' else '[]'::jsonb end) t;
  if ok_types is null or cardinality(ok_types) = 0 then
    ok_types := array['Medical','Dental','Optical','Safety shoes','Accommodation','Travel / mileage','Parking & toll','Meals','Phone & internet','Materials & supplies','Entertainment','Others'];
  end if;
  if ctype is null or not (ctype = any(ok_types)) then raise exception 'Choose a claim type.'; end if;
  if cdate is null or cdate > today or cdate < today - 180 then raise exception 'The receipt date must be within the last 6 months.'; end if;
  if coalesce(sx ->> 'lockdt', '') ~ '^\d{4}-\d{2}-\d{2}$' and cdate::text <= sx ->> 'lockdt' then
    raise exception 'That month is closed in the books. Use a later date or ask your employer.'; end if;
  if amt is null or amt <= 0 or amt > 50000 then raise exception 'Enter the amount.'; end if;
  if (select count(*) from recs c where c.co = s.co and c.t = 'claim' and c.data ->> 'staff' = s.data ->> 'name'
        and c.data ->> 'status' = 'Pending') >= 40 then
    raise exception 'You already have 40 claims waiting. Ask your employer to approve them first.'; end if;
  nid := 'cl-' || replace(gen_random_uuid()::text, '-', '');
  insert into recs (id, co, t, data) values (nid, s.co, 'claim', jsonb_build_object(
    'id', nid, 'co', s.co, 't', 'claim', 'staff', s.data ->> 'name', 'date', cdate::text, 'type', ctype,
    'amt', round(amt, 2), 'status', 'Pending', 'desc', left(coalesce(descr, ''), 500), 'via', 'Staff link',
    'u', (extract(epoch from now()) * 1000)::bigint));
  return nid;
end $$;

create or replace function public.gl_staff_claim_cancel(k text, cid text) returns boolean
  language plpgsql security definer set search_path = public as $$
declare s recs;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  delete from recs c where c.id = cid and c.co = s.co and c.t = 'claim' and c.data ->> 'staff' = s.data ->> 'name' and c.data ->> 'status' = 'Pending' and c.data ->> 'via' = 'Staff link';
  if not found then raise exception 'Only claims you sent here and still waiting for approval can be withdrawn.'; end if;
  return true;
end $$;

create or replace function public.gl_claim_doc_ok(p text) returns boolean
  language sql stable security definer set search_path = public, storage as $$
  select p ~ '^[^/]+/cl-[0-9a-f]{32}/rc-[a-z0-9]{8,40}\.(jpg|jpeg|png|pdf)$'
     and exists (select 1 from public.recs c
                  where c.id = split_part(p, '/', 2) and c.co = split_part(p, '/', 1) and c.t = 'claim'
                    and c.data ->> 'via' = 'Staff link' and c.data ->> 'status' = 'Pending')
     and (select count(*) from storage.objects o
           where o.bucket_id = 'receipts' and o.name like split_part(p, '/', 1) || '/' || split_part(p, '/', 2) || '/%') < 5
$$;

drop policy if exists gl_files_staff_claim on storage.objects;
create policy gl_files_staff_claim on storage.objects for insert to anon
  with check (bucket_id = 'receipts' and public.gl_claim_doc_ok(name));

create or replace function public.gl_staff_claim_doc(k text, cid text, p text, fname text, ftype text, fsize bigint) returns boolean
  language plpgsql security definer set search_path = public, storage as $$
declare s recs; c recs;
begin
  s := gl_staff_by_key(k);
  if s.id is null then raise exception 'This claim link is not valid any more. Ask your employer for a new one.'; end if;
  select * into c from public.recs where id = cid and co = s.co and t = 'claim' and data ->> 'staff' = s.data ->> 'name';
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

revoke all on function public.gl_staff_claim(text) from public;
revoke all on function public.gl_staff_claim_apply(text, date, text, text, numeric) from public;
revoke all on function public.gl_staff_claim_cancel(text, text) from public;
revoke all on function public.gl_claim_doc_ok(text) from public;
revoke all on function public.gl_staff_claim_doc(text, text, text, text, text, bigint) from public;
grant execute on function public.gl_staff_claim(text) to anon, authenticated;
grant execute on function public.gl_staff_claim_apply(text, date, text, text, numeric) to anon, authenticated;
grant execute on function public.gl_staff_claim_cancel(text, text) to anon, authenticated;
grant execute on function public.gl_claim_doc_ok(text) to anon, authenticated;
grant execute on function public.gl_staff_claim_doc(text, text, text, text, text, bigint) to anon, authenticated;
