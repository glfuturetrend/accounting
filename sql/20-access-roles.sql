-- GL Accounting — allow every log-in role the app offers: Accountant ('editor'), Clerk ('clerk'), Viewer ('viewer').
-- Fixes: "Could not add: new row for relation "company_access" violates check constraint "company_access_role_check""
-- when adding or changing a log-in to Clerk in Admin → Clients & Log-ins.
-- Run in Supabase: SQL Editor → New query → paste → Run. Safe to run more than once.
-- Existing log-ins are not changed. NOT VALID means rows already in the table are not re-checked;
-- every new or changed log-in must use one of the three roles.

begin;

alter table public.company_access drop constraint if exists company_access_role_check;
alter table public.company_access
  add constraint company_access_role_check check (role in ('editor', 'clerk', 'viewer')) not valid;

commit;

-- The Clerk role's limits (what a clerk can see and key in) come from 13-clerk-role.sql and 18-clerk-and-team.sql.
do $$
begin
  if to_regprocedure('public.gl_role(text)') is null then
    raise notice 'Clerk rules are not installed yet: also run 13-clerk-role.sql, then 18-clerk-and-team.sql.';
  else
    raise notice 'Done. Clerk rules are installed.';
  end if;
end $$;
