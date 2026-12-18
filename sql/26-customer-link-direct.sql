-- OMNIME ACCOUNTING — customer details link saves straight into Customers (replaces the check-first step of 25).
-- Run after 25-customer-details-link.sql. Safe to run again.
--
-- What the customer sends through newcust.html#k=<key> is now saved directly as a customer:
--   * a customer with the same TIN (not a general TIN) or the same name is updated with what was sent
--     (credit terms, credit limit, salesperson and anything not sent are kept);
--   * otherwise a new customer is added with 30 days' credit terms.
-- Each saved customer is marked with when it came through the link (data.viaLink) so the Customers page can list them.
-- The link still cannot read anything back. At most 30 customers a day per company can come through the link.

create or replace function public.gl_newcust_submit(k text, d jsonb) returns text
  language plpgsql volatile security definer set search_path = public as $$
declare c text; v jsonb := '{}'::jsonb; f text; val text; ex recs; nid text; nv jsonb;
  now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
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
  v := v || jsonb_build_object('tin', upper(v ->> 'tin'));
  if (v ->> 'kind') = 'Company' and (v ->> 'msic') !~ '^[0-9]{5}$' then raise exception 'MSIC code must be 5 digits (00000 if not applicable).'; end if;
  if (v ->> 'idtype') not in ('BRN', 'NRIC', 'PASSPORT', 'ARMY') then raise exception 'Choose the ID type.'; end if;
  if length(v ->> 'name') < 2 then raise exception 'Please fill in the name.'; end if;
  if length(v ->> 'idno') < 5 then raise exception 'Please fill in the registration / IC number.'; end if;
  if (v ->> 'tin') !~ '^[A-Z]{1,2}[0-9]{8,13}$' then raise exception 'Please check the TIN.'; end if;
  if (v ->> 'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please check the email address.'; end if;
  if (select count(*) from recs r where r.co = c and r.t = 'cust'
        and coalesce(r.data ->> 'viaLink', '0') ~ '^\d+$' and (r.data ->> 'viaLink')::bigint > now_ms - 86400000) >= 30 then
    raise exception 'Too many forms were sent today. Please try again tomorrow or contact the supplier.'; end if;

  -- Only the fields that were filled in; empty ones never wipe what the customer list already has.
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into nv
  from jsonb_each(v) e where e.value <> '""'::jsonb;
  if (v ->> 'kind') = 'Individual' then nv := nv - 'person'; end if;

  select * into ex from recs r
  where r.co = c and r.t = 'cust'
    and ((v ->> 'tin') not like 'EI000000000%' and upper(coalesce(r.data ->> 'tin', '')) = v ->> 'tin'
         or lower(btrim(coalesce(r.data ->> 'name', ''))) = lower(v ->> 'name'))
  order by (upper(coalesce(r.data ->> 'tin', '')) = v ->> 'tin') desc
  limit 1 for update;

  if ex.id is not null then
    update recs set data = ex.data || nv || jsonb_build_object('viaLink', now_ms, 'u', now_ms) where id = ex.id;
    return ex.id;
  end if;
  nid := 'cu-' || replace(gen_random_uuid()::text, '-', '');
  insert into recs (id, co, t, data) values (nid, c, 'cust',
    jsonb_build_object('terms', 30, 'country', 'Malaysia') || nv
    || jsonb_build_object('id', nid, 'co', c, 't', 'cust', 'viaLink', now_ms, 'u', now_ms));
  return nid;
end $$;

revoke all on function public.gl_newcust_submit(text, jsonb) from public;
grant execute on function public.gl_newcust_submit(text, jsonb) to anon, authenticated;
