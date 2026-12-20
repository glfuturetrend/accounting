-- OMNIME ACCOUNTING — self-service 14-day free trial.
-- A new sign-up with no company can start one trial: it creates their own company (Gold features), links their
-- log-in as owner, and after 14 days the account turns view-only until an admin marks the trial as paid.
-- Safe to run more than once. Existing companies, log-ins and records are not changed.

create table if not exists public.trials (
  email   text primary key,
  company text not null,
  started timestamptz not null default now(),
  ends    timestamptz not null,
  paid    boolean not null default false
);
alter table public.trials enable row level security;
drop policy if exists gl_trials_read on public.trials;
create policy gl_trials_read on public.trials for select to authenticated using (gl_is_admin() or lower(email) = gl_email());
drop policy if exists gl_trials_admin on public.trials;
create policy gl_trials_admin on public.trials for all to authenticated using (gl_is_admin()) with check (gl_is_admin());

create or replace function public.gl_start_trial(cname text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  em text := gl_email();
  n  text := upper(regexp_replace(trim(coalesce(cname, '')), '\s+', ' ', 'g'));
  e  timestamptz := now() + interval '14 days';
begin
  if em = '' then raise exception 'Please sign in first'; end if;
  if gl_is_admin() or gl_is_demo() then raise exception 'Admin and demo log-ins do not need a trial'; end if;
  if exists (select 1 from trials where lower(email) = em) then raise exception 'This email has already used its free trial'; end if;
  if exists (select 1 from company_access where lower(email) = em) then raise exception 'This log-in is already linked to a company'; end if;
  if length(n) < 3 or length(n) > 80 then raise exception 'Company name must be 3 to 80 characters'; end if;
  if exists (select 1 from companies where upper(name) = n) then
    raise exception 'That company name is already registered here. Add something to make it unique, for example the town.';
  end if;
  insert into companies (name, customer, perms) values (n, em, jsonb_build_object('plan', 'gold', 'pdf', true, 'wa', true, 'mail', true, 'trial', true));
  insert into company_access (email, company, role) values (em, n, 'editor');
  insert into trials (email, company, ends) values (em, n, e);
  return jsonb_build_object('company', n, 'ends', e);
end $$;
revoke execute on function public.gl_start_trial(text) from public, anon;
grant execute on function public.gl_start_trial(text) to authenticated;

-- A finished, unpaid trial is view-only, exactly like a paused account.
create or replace function public.gl_is_suspended()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from suspended where lower(email) = gl_email())
      or exists (select 1 from trials where lower(email) = gl_email() and not paid and ends < now())
$$;

-- The app reads trials (and admins update them through RLS above).
grant select, update on public.trials to authenticated;
