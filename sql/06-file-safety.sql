-- GL Accounting — uploaded documents can no longer be deleted by customer log-ins.
-- Run in Supabase: SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
-- (The same rule is in 01-security.sql, so re-running 01 later keeps it.)
--
-- Before: any company editor could delete that company's files.
-- After:  only an admin (or a demo account in its own sandbox) can delete a file.
--         Nobody can overwrite a file (there is no update rule). Reading and uploading are unchanged.

begin;
drop policy if exists gl_files_delete on storage.objects;
create policy gl_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (gl_is_admin() or gl_demo_owns((storage.foldername(name))[1])));
commit;

-- Check: should list exactly 3 rules (gl_files_read, gl_files_add, gl_files_delete)
select policyname, cmd from pg_policies where schemaname = 'storage' and tablename = 'objects' order by 1;
