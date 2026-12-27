-- A company can use its own sales invoice numbers (Company Setup → Next sales invoice number), for example AB26-0054 or I-000032.
-- A log-in limited to one branch cannot see the other branches' invoices, so it asks this function for the last number of each kind.
-- Before, only numbers like INV-26-0001 were given back; now the last sales invoice number of every style and length (I-000035R counts as I-000035).
-- Nothing else is changed: no table, no data, no access rule. Safe to run again.

create or replace function public.gl_used_nos(c text) returns jsonb language sql stable security definer set search_path to 'public' as
$$ with ok as materialized (select x from unnest(array['sale', 'quo', 'so', 'tdo', 'cn', 'dn', 'po', 'pur', 'exp', 'appt', 'mem']) x where gl_can_read_t(c, x))
   select case when gl_can_read(c) then jsonb_build_object(
     'nos', coalesce((with n as materialized (
            select r.t k, r.data ->> 'no' no from recs r where r.co = c and r.t in (select x from ok)
            union all
            select case r.t when 'pur' then 'PV' else 'OR' end, q ->> 'no' from recs r,
              jsonb_array_elements(case when jsonb_typeof(r.data -> 'pays') = 'array' then r.data -> 'pays' else '[]'::jsonb end) q
              where r.co = c and r.t in ('sale', 'pur') and r.t in (select x from ok))
        select jsonb_object_agg(k, l) from (select k, jsonb_agg(v) l from (
          select k, p || lpad(m::text, 4, '0') v from (
            select k, (regexp_match(no, '^(.*-)\d{1,9}$'))[1] p, max((regexp_match(no, '-(\d{1,9})$'))[1]::bigint) m from n
              where k <> 'sale' and no ~ '-\d\d-\d{1,9}$' group by 1, 2) g
          union all
          select 'sale', max(s) from (select regexp_replace(regexp_replace(no, '[.\s]+$', ''), '(\d)[A-Za-z]$', '\1') s from n where k = 'sale') z
            where s ~ '\d$' group by regexp_replace(s, '\d{1,9}$', ''), length(s)) u group by k) o), '{}'::jsonb),
     'ce', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'no', e.data ->> 'no', 'u', coalesce(e.data ->> 'einvUuid', ''), 's', coalesce(e.data ->> 'einvStatus', '')))
        from recs e, jsonb_array_elements_text(case when jsonb_typeof(e.data -> 'sales') = 'array' then e.data -> 'sales' else '[]'::jsonb end) x
        join recs s on s.id = x where e.co = c and e.t = 'ceinv' and s.co = c and s.t = 'sale' and gl_can_read_t(c, 'sale') and gl_br_see(c, 'sale', s.data)), '[]'::jsonb)) end $$;
