-- 31: the accounting firm's brand for one company, for the PDF footer.
-- A client's own log-ins can't read the firms table, so this gives them only what the footer needs:
-- the firm's name, whether it is white label, its brand name and logo address.
-- Returns nothing unless the caller can open that company (OMNIME admin, a log-in on the company, or the firm's own staff).
create or replace function public.gl_co_brand(c text) returns jsonb
  language sql stable security definer set search_path = public as
$$
  select jsonb_build_object(
           'name', f.name,
           'own',  f.mode = 'own' and coalesce(f.brand_name, '') <> '',
           'bn',   coalesce(nullif(f.brand_name, ''), f.name),
           'logo', coalesce(f.brand_logo, ''))
  from companies co
  join firms f on f.id = coalesce(co.perms ->> 'firm', co.perms ->> 'firmown')
  where co.name = c
    and (gl_is_admin()
         or exists (select 1 from company_access a where a.company = c and lower(a.email) = gl_email())
         or gl_firm_role(f.id) is not null)
$$;
revoke all on function public.gl_co_brand(text) from public;
grant execute on function public.gl_co_brand(text) to authenticated;
