-- 30. Database used by each company (OMNIME admin only): records, data size and uploaded files.
create or replace function public.gl_admin_db_usage() returns jsonb
  language plpgsql stable security definer set search_path = public, storage as $$
begin
  if not gl_is_admin() then raise exception 'Admins only'; end if;
  return coalesce((
    select jsonb_object_agg(co, jsonb_build_object('recs', n, 'bytes', b, 'files', coalesce(f.fn, 0), 'fbytes', coalesce(f.fb, 0)))
    from (select co, count(*) n, sum(pg_column_size(data))::bigint b from public.recs group by co) r
    left join (select split_part(name, '/', 1) fco, count(*) fn, sum(coalesce((metadata ->> 'size')::bigint, 0))::bigint fb
                 from storage.objects where bucket_id = 'receipts' group by 1) f on f.fco = r.co), '{}'::jsonb);
end $$;
revoke all on function public.gl_admin_db_usage() from public;
grant execute on function public.gl_admin_db_usage() to authenticated;
revoke all on function public.gl_admin_db_usage() from anon;
