-- 32. Database used by each accounting firm (OMNIME admin only): one total per firm, its own company and its client
-- companies together. Company names are not returned, so the firm's clients stay private. Read only: changes no records.
create or replace function public.gl_admin_firm_usage() returns jsonb
  language plpgsql stable security definer set search_path = public, storage as $$
begin
  if not gl_is_admin() then raise exception 'Admins only'; end if;
  return (
    with m as (select firm_id fid, company co, false own from firm_clients
               union select perms ->> 'firmown', name, true from companies where perms ? 'firmown'),
         r as (select co, count(*) n, sum(pg_column_size(data))::bigint b from public.recs where co in (select co from m) group by co),
         s as (select split_part(name, '/', 1) co, count(*) fn, sum(coalesce((metadata ->> 'size')::bigint, 0))::bigint fb
                 from storage.objects where bucket_id = 'receipts' group by 1),
         t as (select m.fid, count(*) filter (where own) own, count(*) filter (where not own) clients, sum(coalesce(r.n, 0)) recs,
                      sum(coalesce(r.b, 0)) bytes, sum(coalesce(s.fn, 0)) files, sum(coalesce(s.fb, 0)) fbytes
                 from m left join r on r.co = m.co left join s on s.co = m.co group by m.fid)
    select coalesce(jsonb_object_agg(f.id, jsonb_build_object('own', coalesce(t.own, 0), 'clients', coalesce(t.clients, 0), 'recs', coalesce(t.recs, 0),
             'bytes', coalesce(t.bytes, 0), 'files', coalesce(t.files, 0), 'fbytes', coalesce(t.fbytes, 0))), '{}'::jsonb)
      from firms f left join t on t.fid = f.id);
end $$;
revoke all on function public.gl_admin_firm_usage() from public;
revoke all on function public.gl_admin_firm_usage() from anon;
grant execute on function public.gl_admin_firm_usage() to authenticated;
