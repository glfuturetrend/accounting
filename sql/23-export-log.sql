-- OMNIME ACCOUNTING — log of every audit pack / data download (who, when, which period, file fingerprint).
-- Lets an owner or auditor prove which copy of the books was handed over. Rows cannot be changed or deleted.
-- Safe to run more than once. Existing tables and records are not changed.

create table if not exists public.gl_exports (
  id        bigserial primary key,
  at        timestamptz not null default now(),
  by_email  text not null default gl_email(),
  co        text not null,
  kind      text not null,
  period_from date,
  period_to   date,
  records   integer,
  files     integer,
  sha256    text
);
alter table public.gl_exports enable row level security;
drop policy if exists gl_exports_add on public.gl_exports;
create policy gl_exports_add on public.gl_exports for insert to authenticated
  with check (gl_can_read(co) and lower(by_email) = gl_email());
drop policy if exists gl_exports_read on public.gl_exports;
create policy gl_exports_read on public.gl_exports for select to authenticated
  using (gl_is_admin() or gl_can_read(co));
-- No update / delete policy: once written, a log line stays.
create index if not exists gl_exports_co_at on public.gl_exports (co, at desc);

-- The app may read and add log lines (never change or delete them).
grant select, insert on public.gl_exports to authenticated;
grant usage, select on sequence public.gl_exports_id_seq to authenticated;
