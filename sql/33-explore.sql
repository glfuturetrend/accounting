-- 33: OMNIME Explore — the public directory at omnime.com.my/explore.html.
-- Lists only companies the OMNIME admin set to "Listed" (companies.perms.explore), and only what the Explore card holds:
-- name, business field, city, state, short description, up to 6 service names, the booking link name
-- (only while online booking is on), WhatsApp number and website typed in for Explore, plus a rank for ordering
-- (higher OMNIME membership first; never the plan name) and whether the company is an OMNIME accounting-firm partner.
create or replace function public.explore_list() returns jsonb
  language sql stable security definer set search_path = public as
$$
  select coalesce(jsonb_agg(x order by (x ->> 'rank')::int desc, x ->> 'name'), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'name',  left(coalesce(nullif(r.data ->> 'ex_name', ''), nullif(r.data ->> 'bk_title', ''), r.co), 80),
      'cat',   left(coalesce(nullif(r.data ->> 'ex_cat', ''), 'Others'), 40),
      'city',  left(coalesce(r.data ->> 'ex_city', ''), 60),
      'state', left(coalesce(r.data ->> 'ex_state', ''), 40),
      'desc',  left(coalesce(r.data ->> 'ex_desc', ''), 200),
      'svc',   coalesce((select jsonb_agg(left(q.value ->> 'n', 60))
                         from (select value from jsonb_array_elements(bk_arr(r.data -> 'bk_services')) limit 6) q), '[]'::jsonb),
      'slug',  case when r.data ->> 'bk_on' = 'true'
                     and exists (select 1 from companies k where k.name = r.co and k.appt)
                    then coalesce(r.data ->> 'bk_slug', '') else '' end,
      'wa',    left(regexp_replace(coalesce(r.data ->> 'ex_wa', ''), '[^0-9]', '', 'g'), 15),
      'web',   case when coalesce(r.data ->> 'ex_web', '') ~* '^https?://[^[:space:]]+$'
                    then left(r.data ->> 'ex_web', 200) else '' end,
      'rank',  case when coalesce(k.perms ->> 'firmown', '') <> '' then 6
                    when coalesce(k.perms ->> 'firm', '') <> '' then 5
                    else case lower(coalesce(k.perms ->> 'plan', ''))
                           when 'vip' then 6 when 'diamond' then 5 when 'platinum' then 4
                           when 'gold' then 3 when 'silver' then 2 when 'business' then 2
                           when 'bronze' then 1 when 'starter' then 1 else 0 end end,
      'partner', coalesce(k.perms ->> 'firmown', '') <> ''
    ) as x
    from recs r
    join companies k on k.name = r.co
    where r.t = 'set'
      and k.perms ->> 'explore' = 'true'
  ) t
$$;
revoke all on function public.explore_list() from public;
grant execute on function public.explore_list() to anon, authenticated;
