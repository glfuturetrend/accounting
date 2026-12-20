-- OMNIME — accounting firm portal.
-- Adds accounting firms, their staff and their client companies. A firm's staff get access to the firm's
-- clients through the normal company_access list, so every existing security rule (read, edit, clerk limits,
-- paused accounts) keeps working unchanged. Nothing existing is changed or deleted.
-- Run in Supabase: SQL Editor → New query → paste → Run. Safe to run more than once.

begin;

-- ---------- tables ----------
create table if not exists public.firms (
  id          text primary key,                                   -- short code, e.g. 'tanpartners'
  name        text not null,                                      -- e.g. 'Tan & Partners PLT'
  mode        text not null default 'omnime' check (mode in ('omnime', 'own')),  -- OMNIME brand or firm's own brand (white label)
  brand_name  text,                                               -- shown instead of OMNIME in mode 'own'
  brand_logo  text,                                               -- logo address in mode 'own'
  brand_color text,
  min_clients int  not null default 10,                           -- minimum purchase
  created_at  timestamptz not null default now()
);

create table if not exists public.firm_staff (
  firm_id  text not null references public.firms(id) on delete cascade,
  email    text not null,
  role     text not null default 'accountant' check (role in ('owner', 'accountant', 'clerk')),
  added_at timestamptz not null default now(),
  primary key (firm_id, email)
);

create table if not exists public.firm_clients (
  firm_id  text not null references public.firms(id) on delete cascade,
  company  text not null unique,                                  -- one firm per client company
  added_at timestamptz not null default now(),
  primary key (firm_id, company)
);

alter table public.firms        enable row level security;
alter table public.firm_staff   enable row level security;
alter table public.firm_clients enable row level security;

-- ---------- who is in which firm ----------
create or replace function public.gl_firm_role(f text) returns text
  language sql stable security definer set search_path = public as
  $$ select role from firm_staff where firm_id = f and lower(email) = gl_email() $$;

-- Firm staff see their own firm; OMNIME admins see and manage all firms (firms are created by OMNIME admin).
drop policy if exists gl_firms_read   on public.firms;
drop policy if exists gl_firms_admin  on public.firms;
drop policy if exists gl_fstaff_read  on public.firm_staff;
drop policy if exists gl_fstaff_admin on public.firm_staff;
drop policy if exists gl_fcli_read    on public.firm_clients;
drop policy if exists gl_fcli_admin   on public.firm_clients;
create policy gl_firms_read   on public.firms        for select to authenticated using (gl_is_admin() or gl_firm_role(id) is not null);
create policy gl_firms_admin  on public.firms        for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());
create policy gl_fstaff_read  on public.firm_staff   for select to authenticated using (gl_is_admin() or gl_firm_role(firm_id) is not null);
create policy gl_fstaff_admin on public.firm_staff   for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());
create policy gl_fcli_read    on public.firm_clients for select to authenticated using (gl_is_admin() or gl_firm_role(firm_id) is not null);
create policy gl_fcli_admin   on public.firm_clients for all    to authenticated using (gl_is_admin()) with check (gl_is_admin());

-- Firm role → company log-in role: owner and accountant = Accountant ('editor'), clerk = Clerk.
create or replace function public.gl_firm_co_role(r text) returns text
  language sql immutable as $$ select case when r = 'clerk' then 'clerk' else 'editor' end $$;

-- ---------- firm owner / accountant: add a client company ----------
create or replace function public.gl_firm_add_client(f text, c text) returns text
  language plpgsql security definer set search_path = public as $$
declare r text := gl_firm_role(f); n text := btrim(c);
begin
  if gl_is_suspended() then raise exception 'Your account is paused'; end if;
  if r is null or r = 'clerk' then raise exception 'Only the firm owner or an accountant can add clients'; end if;
  if n = '' then raise exception 'Company name is empty'; end if;
  if exists (select 1 from firm_clients where company = n and firm_id <> f) then raise exception 'This company is already with another firm'; end if;
  if exists (select 1 from companies where name = n) and not exists (select 1 from company_access where company = n and lower(email) = gl_email())
     and not exists (select 1 from firm_clients where company = n and firm_id = f) then
    raise exception 'A company with this name already exists — ask OMNIME to move it to your firm';
  end if;
  insert into companies (name, customer, perms) values (n, (select name from firms where id = f), jsonb_build_object('plan', 'diamond', 'firm', f))
    on conflict (name) do nothing;
  insert into firm_clients (firm_id, company) values (f, n) on conflict do nothing;
  insert into company_access (email, company, role)
    select lower(s.email), n, gl_firm_co_role(s.role) from firm_staff s
    where s.firm_id = f and not exists (select 1 from company_access a where lower(a.email) = lower(s.email) and a.company = n);
  return n;
end $$;

-- ---------- firm owner: add or change a staff member ----------
create or replace function public.gl_firm_set_staff(f text, em text, r text) returns void
  language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(em));
begin
  if gl_is_suspended() then raise exception 'Your account is paused'; end if;
  if gl_firm_role(f) is distinct from 'owner' then raise exception 'Only the firm owner can manage staff'; end if;
  if r not in ('owner', 'accountant', 'clerk') then raise exception 'Unknown role'; end if;
  if e = '' or position('@' in e) = 0 then raise exception 'Enter an email address'; end if;
  insert into firm_staff (firm_id, email, role) values (f, e, r)
    on conflict (firm_id, email) do update set role = excluded.role;
  -- give (or change) access to every client of the firm
  delete from company_access a using firm_clients k where k.firm_id = f and a.company = k.company and lower(a.email) = e;
  insert into company_access (email, company, role) select e, k.company, gl_firm_co_role(r) from firm_clients k where k.firm_id = f;
end $$;

-- ---------- firm owner: remove a staff member (their access to the firm's clients goes too) ----------
create or replace function public.gl_firm_remove_staff(f text, em text) returns void
  language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(em));
begin
  if gl_firm_role(f) is distinct from 'owner' then raise exception 'Only the firm owner can manage staff'; end if;
  if e = gl_email() then raise exception 'You cannot remove yourself'; end if;
  delete from company_access a using firm_clients k where k.firm_id = f and a.company = k.company and lower(a.email) = e;
  delete from firm_staff where firm_id = f and lower(email) = e;
end $$;

revoke execute on function public.gl_firm_role(text), public.gl_firm_add_client(text, text),
  public.gl_firm_set_staff(text, text, text), public.gl_firm_remove_staff(text, text) from public, anon;
grant execute on function public.gl_firm_role(text), public.gl_firm_add_client(text, text),
  public.gl_firm_set_staff(text, text, text), public.gl_firm_remove_staff(text, text) to authenticated;

commit;

-- A firm is created by an OMNIME admin, e.g.:
--   insert into firms (id, name) values ('tanpartners', 'Tan & Partners PLT');
--   insert into firm_staff (firm_id, email, role) values ('tanpartners', 'owner@tanpartners.my', 'owner');
