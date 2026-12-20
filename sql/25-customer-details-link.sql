-- OMNIME ACCOUNTING — customer details link (newcust.html)
-- Run after 01–04. Safe to run again. Same design as 15-new-staff-link.sql.
--
-- Each company can get one private link (newcust.html#k=<key>). The key is a long random
-- value kept on the company's settings record (data.ncKey). With it the page can only:
--   * read the company name, and
--   * send in one customer's details (name, trade name, BRN / IC, TIN, MSIC, SST / tourism tax /
--     previous GST no., email, phone, address, country),
--     saved as a record of type 'ncreq'.
-- It cannot read anything back: no customer list, invoices or other company data.
-- An admin or Accountant creates, shares and resets the link on the Customers page and adds
-- each one as a customer after checking. Clerks cannot see these records (see 18-clerk-and-team.sql).

create or replace function public.gl_newcust_co(k text) returns text
  language sql stable security definer set search_path = public as $$
  select r.co from recs r
  where length(coalesce(k, '')) >= 32 and r.t = 'set' and r.data ->> 'ncKey' = k
  limit 1
$$;
revoke all on function public.gl_newcust_co(text) from public, anon, authenticated;

create or replace function public.gl_newcust_info(k text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare c text;
begin
  c := gl_newcust_co(k);
  if c is null then raise exception 'This link is not valid any more. Please ask the supplier for a new one.'; end if;
  return jsonb_build_object('company', c);
end $$;

create or replace function public.gl_newcust_submit(k text, d jsonb) returns text
  language plpgsql volatile security definer set search_path = public as $$
declare c text; nid text; v jsonb := '{}'::jsonb; f text; val text;
  lim constant jsonb := '{"kind":12,"res":10,"name":150,"trade":150,"idtype":10,"idno":40,"person":120,"tin":20,
                          "msic":5,"msicDesc":200,"sstno":40,"ttx":40,"gst":40,"email":120,"phone":30,"addr":400,
                          "postcode":12,"city":60,"country":60,"state":60}';
begin
  c := gl_newcust_co(k);
  if c is null then raise exception 'This link is not valid any more. Please ask the supplier for a new one.'; end if;
  if jsonb_typeof(d) <> 'object' then raise exception 'Nothing was sent.'; end if;
  for f in select jsonb_object_keys(lim) loop
    val := btrim(coalesce(d ->> f, ''));
    v := v || jsonb_build_object(f, left(val, (lim ->> f)::int));
  end loop;
  if (v ->> 'kind') not in ('Company', 'Individual') then raise exception 'Choose company or individual.'; end if;
  if (v ->> 'res') not in ('Local', 'Foreign') then raise exception 'Choose Malaysian or foreign.'; end if;
  if (v ->> 'res') = 'Foreign' and (v ->> 'tin') = '' then v := v || '{"tin":"EI00000000020"}'::jsonb; end if;
  if (v ->> 'kind') = 'Company' and (v ->> 'msic') !~ '^[0-9]{5}$' then raise exception 'MSIC code must be 5 digits (00000 if not applicable).'; end if;
  if (v ->> 'idtype') not in ('BRN', 'NRIC', 'PASSPORT', 'ARMY') then raise exception 'Choose the ID type.'; end if;
  if length(v ->> 'name') < 2 then raise exception 'Please fill in the name.'; end if;
  if length(v ->> 'idno') < 5 then raise exception 'Please fill in the registration / IC number.'; end if;
  if upper(v ->> 'tin') !~ '^[A-Z]{1,2}[0-9]{8,13}$' then raise exception 'Please check the TIN.'; end if;
  if (v ->> 'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please check the email address.'; end if;
  if (select count(*) from recs r where r.co = c and r.t = 'ncreq' and coalesce(r.data ->> 'status', '') <> 'Added') >= 50 then
    raise exception 'The supplier has many forms waiting to be checked. Please try again later.'; end if;
  if exists (select 1 from recs r where r.co = c and r.t = 'ncreq' and coalesce(r.data ->> 'status', '') <> 'Added'
             and upper(r.data ->> 'tin') = upper(v ->> 'tin') and r.data ->> 'idno' = v ->> 'idno') then
    raise exception 'Your details were already sent. Thank you!'; end if;
  nid := 'ncr-' || replace(gen_random_uuid()::text, '-', '');
  insert into recs (id, co, t, data) values (nid, c, 'ncreq', v || jsonb_build_object(
    'tin', upper(v ->> 'tin'), 'id', nid, 'co', c, 't', 'ncreq', 'status', 'New', 'u', (extract(epoch from now()) * 1000)::bigint));
  return nid;
end $$;

revoke all on function public.gl_newcust_info(text), public.gl_newcust_submit(text, jsonb) from public;
grant execute on function public.gl_newcust_info(text), public.gl_newcust_submit(text, jsonb) to anon, authenticated;
