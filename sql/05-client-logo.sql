-- GL Accounting — let every customer log-in (including view-only) add their own company logo.
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
-- Needs 01-security.sql first.
drop function if exists public.gl_set_logo(text, text);
--
-- View-only log-ins still cannot change anything else: this function only touches the "logo"
-- of a company the caller can already see, and only accepts a PNG/JPG picture up to about 450 KB.

create or replace function public.gl_set_logo(c text, logo text) returns text
  language plpgsql volatile security definer set search_path = public as $$
declare sid text;
begin
  if coalesce(gl_email(), '') = '' or not gl_can_read(c) or (gl_is_suspended() and not gl_is_admin()) then raise exception 'Not allowed'; end if;
  logo := nullif(logo, '');
  if logo is not null and (length(logo) > 600000 or logo !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$') then
    raise exception 'Please use a PNG or JPG picture under 450 KB';
  end if;
  select id into sid from recs where co = c and t = 'set' order by id limit 1;
  if sid is null then
    if logo is null then return null; end if;
    sid := 'set-' || replace(gen_random_uuid()::text, '-', '');
    insert into recs (id, co, t, data) values (sid, c, 'set', jsonb_build_object(
      'id', sid, 'co', c, 't', 'set', 'logo', logo, 'u', (extract(epoch from now()) * 1000)::bigint));
  elsif logo is null then
    update recs set data = (data - 'logo') || jsonb_build_object('u', (extract(epoch from now()) * 1000)::bigint) where id = sid;
  else
    update recs set data = data || jsonb_build_object('logo', logo, 'u', (extract(epoch from now()) * 1000)::bigint) where id = sid;
  end if;
  return sid;
end $$;

revoke execute on function public.gl_set_logo(text, text) from public, anon;
grant execute on function public.gl_set_logo(text, text) to authenticated;
