-- GL Accounting — show the company logo on its public booking page.
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
--
-- Returns only the logo picture of a company whose online booking is switched on, looked up by the
-- booking page's link name. Nothing else about the company is returned.

create or replace function public.booking_logo(slug text) returns text
  language sql stable security definer set search_path = public as $$
  select r.data ->> 'logo' from recs r
  where r.t = 'set' and coalesce(slug, '') <> '' and r.data ->> 'bk_slug' = slug
    and r.data ->> 'bk_on' = 'true'
    and coalesce(r.data ->> 'logo', '') ~ '^data:image/(png|jpeg);base64,'
  limit 1 $$;

revoke all on function public.booking_logo(text) from public;
grant execute on function public.booking_logo(text) to anon, authenticated;
