-- 42. Claims in a foreign currency, also from the staff and director claim links (claim.html).
--  * A claim keeps the currency (fc), the amount in it (fa) and the rate in RM for 1 unit (fr) next to amt. amt is always RM and stays the only amount the books use.
--  * gl_staff_claim_send holds the rules for sending a claim. gl_staff_claim_apply keeps its name and boxes and calls it, so a page that is still open works on.
--  * The RM amount must be the foreign amount times the rate. The rate itself is shown to whoever approves the claim, next to Bank Negara's.
-- No table and no saved record is changed. Run after 41. Safe to run again.

create or replace function public.gl_staff_claim_send(k text, cdate date, ctype text, descr text, amt numeric, fc text default null, fa numeric default null, fr numeric default null) returns text
  language plpgsql security definer set search_path = public as $$
declare s recs; sx jsonb; nid text; today date := (now() at time zone 'Asia/Kuala_Lumpur')::date; ok_types text[]; boss text; cx jsonb := '{}'::jsonb;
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
  if amt is null or not (amt > 0 and amt <= 50000) then raise exception 'Enter the amount.'; end if;
  if coalesce(fc, '') <> '' then
    if not (fc = any (array['USD','SGD','CNY','EUR','GBP','AUD','HKD','JPY','THB','IDR','INR','KRW','TWD','PHP','VND','AED','SAR','CHF','CAD','NZD','BND','PKR','MMK','KHR','EGP','NPR','BDT'])) then
      raise exception 'Choose the currency from the list.'; end if;
    if fa is null or fr is null or not (fa > 0 and fa <= 100000000000 and fr > 0 and fr <= 1000) then raise exception 'Enter the amount.'; end if;
    if abs(round(fa, 2) * fr - amt) > 0.011 then raise exception 'The RM amount does not match the exchange rate. Please refresh the page and try again.'; end if;
    cx := jsonb_build_object('fc', fc, 'fa', round(fa, 2), 'fr', trim_scale(round(fr, 14)));
  end if;
  if (select count(*) from recs c where c.co = s.co and c.t = 'claim' and gl_name_key(c.data ->> 'staff') = gl_name_key(s.data ->> 'name')
        and c.data ->> 'status' = 'Pending') >= 40 then
    raise exception 'You already have 40 claims waiting. Ask % to approve them first.', boss; end if;
  nid := 'cl-' || replace(gen_random_uuid()::text, '-', '');
  insert into recs (id, co, t, data) values (nid, s.co, 'claim', jsonb_build_object(
    'id', nid, 'co', s.co, 't', 'claim', 'staff', s.data ->> 'name', 'date', cdate::text, 'type', ctype,
    'amt', round(amt, 2), 'status', 'Pending', 'desc', left(coalesce(descr, ''), 500), 'via', case when s.t = 'dir' then 'Director link' else 'Staff link' end,
    'u', (extract(epoch from now()) * 1000)::bigint) || cx);
  return nid;
end $$;
revoke all on function public.gl_staff_claim_send(text, date, text, text, numeric, text, numeric, numeric) from public;
grant execute on function public.gl_staff_claim_send(text, date, text, text, numeric, text, numeric, numeric) to anon, authenticated;

create or replace function public.gl_staff_claim_apply(k text, cdate date, ctype text, descr text, amt numeric) returns text
  language sql security definer set search_path = public as $$ select gl_staff_claim_send(k, cdate, ctype, descr, amt) $$;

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
               'amt', c.data -> 'amt', 'fc', c.data ->> 'fc', 'fa', c.data -> 'fa', 'fr', c.data -> 'fr', 'status', c.data ->> 'status', 'paidIn', c.data ->> 'paidIn', 'paidDate', c.data ->> 'paidDate',
               'via', c.data ->> 'via', 'doc', c.data -> 'att' ->> 'name') order by c.data ->> 'date' desc)
      from recs c
      where c.co = s.co and c.t = 'claim' and gl_name_key(c.data ->> 'staff') = gl_name_key(st ->> 'name')
        and coalesce(c.data ->> 'date', '') >= to_char(date_trunc('month', (now() at time zone 'Asia/Kuala_Lumpur') - interval '400 days'), 'YYYY-MM-DD')), '[]'::jsonb));
end $$;
