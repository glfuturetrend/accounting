-- GL Accounting — company activity report for the scheduled reminders (8am, 1pm, 5pm).
-- Run in Supabase: SQL Editor → New query → paste → Run. Safe to run more than once.
--
-- It creates a report that a scheduled Claude task can read, and nobody else:
-- the caller must send a secret report key in the "X-Report-Key" header.
-- The report shows only company names, when each last changed a transaction, how many
-- changes today, important dates that are due or overdue, and leave applications waiting for
-- approval (staff name, leave type and dates). It cannot read or change any other records.
--
-- The last line shows the report key. Copy it into the Claude environment "accounting":
--   Network secrets → host lkapftrwbwextflfysyv.supabase.co → header X-Report-Key → the key.
-- To change the key later: delete from gl_secrets where name = 'report_key'; then run this again.

begin;

create table if not exists public.gl_secrets (name text primary key, value text not null);
alter table public.gl_secrets enable row level security;          -- no rules = no access from the website
revoke all on public.gl_secrets from anon, authenticated;
insert into public.gl_secrets (name, value)
  values ('report_key', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
  on conflict (name) do nothing;

create or replace function public.gl_activity_report() returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare
  hdr jsonb; k text;
  tx text[] := array['sale','pur','exp','loan','stat','pay','claim','appt','mem','quo','cn'];
  today_myt date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  day0 bigint := (extract(epoch from (date_trunc('day', now() at time zone 'Asia/Kuala_Lumpur') at time zone 'Asia/Kuala_Lumpur')) * 1000)::bigint;
begin
  begin hdr := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hdr := null; end;
  k := coalesce(hdr ->> 'x-report-key', '');
  if k = '' or k is distinct from (select value from gl_secrets where name = 'report_key') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'generated_at', to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD HH24:MI'),
    'time_zone', 'Asia/Kuala_Lumpur',
    'companies', coalesce((
      select jsonb_agg(x order by x ->> 'company') from (
        select jsonb_build_object(
          'company', c.name,
          'reminders', not coalesce((c.perms ->> 'noRemind')::boolean, false),
          'last_update', to_char(to_timestamp(greatest(a.last_ms, nl.ms) / 1000.0) at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM-DD HH24:MI'),
          'nothing_to_update_today', coalesce(nl.ms >= day0, false),
          'changes_today', a.today,
          'dates_due', coalesce(d.due, '[]'::jsonb),
          'leave_pending', coalesce(lp.items, '[]'::jsonb),
          'contracts_unstamped', coalesce(cs.items, '[]'::jsonb),
          'cp22_pending', coalesce(cp.items, '[]'::jsonb)) as x
        from companies c
        left join lateral (
          select max((r.data ->> 'u')::bigint) as last_ms,
                 count(*) filter (where (r.data ->> 'u')::bigint >= day0) as today
          from recs r
          where r.co = c.name and r.t = any (tx) and r.data ->> 'u' ~ '^\d{10,15}$') a on true
        left join lateral (
          -- "Nothing to update today" button on the Company activity page (counts as an update)
          select case when c.perms ->> 'nilAt' ~ '^\d{10,15}$' then (c.perms ->> 'nilAt')::bigint end as ms) nl on true
        left join lateral (
          -- Important dates that are overdue or inside their reminder window
          select jsonb_agg(jsonb_build_object('title', coalesce(nullif(i.data ->> 'title', ''), i.data ->> 'kind'),
                   'due', i.data ->> 'date', 'days_left', (i.data ->> 'date')::date - today_myt) order by i.data ->> 'date') as due
          from recs i
          where i.co = c.name and i.t = 'idate' and coalesce((i.data ->> 'done')::boolean, false) = false
            and i.data ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
            and (i.data ->> 'date')::date - today_myt <= coalesce(nullif(i.data ->> 'remind', '')::numeric, 30)) d on true
        left join lateral (
          -- Leave applications waiting for approval (first name and dates only)
          select jsonb_agg(jsonb_build_object('staff', l.data ->> 'staff', 'type', l.data ->> 'type', 'from', l.data ->> 'from',
                   'to', l.data ->> 'to', 'days', l.data -> 'days', 'via', l.data ->> 'via') order by l.data ->> 'from') as items
          from recs l
          where l.co = c.name and l.t = 'leave' and l.data ->> 'status' = 'Pending') lp on true
        left join lateral (
          -- New staff whose employment contract is not stamped yet (due 30 days after joining; joined in the last 90 days)
          select jsonb_agg(jsonb_build_object('staff', st.data ->> 'name', 'joined', st.data ->> 'join',
                   'due', ((st.data ->> 'join')::date + 30)::text,
                   'days_left', ((st.data ->> 'join')::date + 30) - today_myt) order by st.data ->> 'join') as items
          from recs st
          where st.co = c.name and st.t = 'staff' and coalesce(st.data ->> 'stamped', '') = ''
            and st.data ->> 'join' ~ '^\d{4}-\d{2}-\d{2}$'
            and (st.data ->> 'join')::date >= today_myt - 90
            and not (coalesce(st.data ->> 'resign', '') ~ '^\d{4}-\d{2}-\d{2}$' and (st.data ->> 'resign')::date <= today_myt)) cs on true
        left join lateral (
          -- New staff not yet reported to LHDN with CP22 (due 30 days after joining; joined in the last 90 days)
          select jsonb_agg(jsonb_build_object('staff', st.data ->> 'name', 'joined', st.data ->> 'join',
                   'due', ((st.data ->> 'join')::date + 30)::text,
                   'days_left', ((st.data ->> 'join')::date + 30) - today_myt) order by st.data ->> 'join') as items
          from recs st
          where st.co = c.name and st.t = 'staff' and coalesce(st.data ->> 'cp22', '') = ''
            and st.data ->> 'join' ~ '^\d{4}-\d{2}-\d{2}$'
            and (st.data ->> 'join')::date >= today_myt - 90
            and not (coalesce(st.data ->> 'resign', '') ~ '^\d{4}-\d{2}-\d{2}$' and (st.data ->> 'resign')::date <= today_myt)) cp on true
        where c.demo_owner is null  -- demo sandboxes are not reported
      ) s), '[]'::jsonb),
    'records_total', (select count(*) from recs));
end $$;

revoke all on function public.gl_activity_report() from public;
grant execute on function public.gl_activity_report() to anon, authenticated;

commit;

select value as report_key from public.gl_secrets where name = 'report_key';
