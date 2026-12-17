-- OMNIME ACCOUNTING — small security tidy-up from the Supabase security check (17 Dec 2026).
-- Safe to run more than once. Changes no data and no app behaviour.
-- 1) Pin the search path of two helper functions so they can't be tricked by a look-alike function.
alter function public.gl_email() set search_path = public;
alter function public.gl_rec_date(text, jsonb) set search_path = public;
-- 2) The audit and lock-date guards are table triggers only; nobody needs to call them directly over the API.
--    (Triggers still fire as before: Postgres checks this permission only when a trigger is created.)
revoke execute on function public.gl_recs_audit() from public, anon, authenticated;
revoke execute on function public.gl_recs_guard() from public, anon, authenticated;
