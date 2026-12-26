-- A real LHDN number is never lost: once the myinvois function has saved a Submitted or Valid e-Invoice on a record,
-- an older copy of that record (another tab, another phone, changes made offline) can't blank it or set it back.
-- Everything else in that save is kept as sent. No table or data is changed. Safe to run again.

create or replace function public.gl_recs_einv_keep() returns trigger
  language plpgsql set search_path = public as $$
declare k text;
begin
  if old.t in ('sale','pur','exp','ceinv') and coalesce(old.data->>'einvUuid', '') <> ''
     and coalesce(old.data->>'einvStatus', '') in ('Submitted','Valid')
     and (coalesce(new.data->>'einvUuid', '') = ''
       or (new.data->>'einvUuid' = old.data->>'einvUuid'
           and (coalesce(new.data->>'einvStatus', '') in ('', 'Sending')
             or (old.data->>'einvStatus' = 'Valid' and new.data->>'einvStatus' = 'Submitted')))) then
    foreach k in array array['einvUuid','einvLong','einvStatus','einvErr','einvSubUid','einvAt'] loop
      if old.data ? k then new.data := new.data || jsonb_build_object(k, old.data->k); else new.data := new.data - k; end if;
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.gl_recs_einv_keep() from public, anon, authenticated;

drop trigger if exists gl_recs_einv_keep on public.recs;
create trigger gl_recs_einv_keep before update on public.recs
  for each row execute function public.gl_recs_einv_keep();
