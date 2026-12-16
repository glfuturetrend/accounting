-- GL Accounting — new staff details link (newstaff.html)
-- Run after 01–04. Safe to run again.
--
-- Each company can get one private link (newstaff.html#k=<key>). The key is a long random
-- value kept on the company's settings record (data.nsKey). With it the page can only:
--   * read the company name, and
--   * send in one new staff member's details, saved as a record of type 'nsreq'.
-- It cannot read anything back: no staff list, salaries or other company data.
-- An admin or Accountant creates, shares and resets the link from Staff & Setup and adds
-- each person as staff after checking. Clerks cannot see these records (see 13-clerk-role.sql).

create or replace function public.gl_newstaff_co(k text) returns text
  language sql stable security definer set search_path = public as $$
  select r.co from recs r
  where length(coalesce(k, '')) >= 32 and r.t = 'set' and r.data ->> 'nsKey' = k
  limit 1
$$;
revoke all on function public.gl_newstaff_co(text) from public, anon, authenticated;

create or replace function public.gl_newstaff_info(k text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare c text;
begin
  c := gl_newstaff_co(k);
  if c is null then raise exception 'This link is not valid any more. Ask your employer for a new one.'; end if;
  return jsonb_build_object('company', c);
end $$;

create or replace function public.gl_newstaff_submit(k text, d jsonb) returns text
  language plpgsql volatile security definer set search_path = public as $$
declare c text; nid text; v jsonb := '{}'::jsonb; f text; val text;
  lim constant jsonb := '{"name":120,"cit":20,"nric":30,"dob":10,"phone":30,"email":120,"addr":400,"bank":60,
                          "bankAcc":40,"bankName":120,"epfmem":30,"taxno":30,"mstat":30,"kids":2,"spouseWork":20}';
begin
  c := gl_newstaff_co(k);
  if c is null then raise exception 'This link is not valid any more. Ask your employer for a new one.'; end if;
  if jsonb_typeof(d) <> 'object' then raise exception 'Nothing was sent.'; end if;
  for f in select jsonb_object_keys(lim) loop
    val := btrim(coalesce(d ->> f, ''));
    v := v || jsonb_build_object(f, left(val, (lim ->> f)::int));
  end loop;
  if length(v ->> 'name') < 2 then raise exception 'Please fill in your full name.'; end if;
  if length(v ->> 'nric') < 5 then raise exception 'Please fill in your IC or passport number.'; end if;
  if (v ->> 'dob') <> '' and (v ->> 'dob') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Check your date of birth.'; end if;
  if (v ->> 'kids') !~ '^\d{0,2}$' then raise exception 'Check the number of children.'; end if;
  if (select count(*) from recs r where r.co = c and r.t = 'nsreq' and coalesce(r.data ->> 'status', '') <> 'Added') >= 20 then
    raise exception 'Your employer has many forms waiting to be checked. Please ask them to check them first.'; end if;
  if exists (select 1 from recs r where r.co = c and r.t = 'nsreq' and coalesce(r.data ->> 'status', '') <> 'Added'
             and r.data ->> 'nric' = v ->> 'nric') then
    raise exception 'Your details were already sent. Your employer will check them soon.'; end if;
  nid := 'nsr-' || replace(gen_random_uuid()::text, '-', '');
  insert into recs (id, co, t, data) values (nid, c, 'nsreq', v || jsonb_build_object(
    'id', nid, 'co', c, 't', 'nsreq', 'status', 'New', 'u', (extract(epoch from now()) * 1000)::bigint));
  return nid;
end $$;

revoke all on function public.gl_newstaff_info(text), public.gl_newstaff_submit(text, jsonb) from public;
grant execute on function public.gl_newstaff_info(text), public.gl_newstaff_submit(text, jsonb) to anon, authenticated;
