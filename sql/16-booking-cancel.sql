-- GL Accounting — customers can cancel their own booking on the public booking page (book.html).
-- Run after 01 and 07. Safe to run again.
--
-- The customer types their booking number and the phone number they booked with. Only a booking
-- of that company with that number AND that phone (last 9 digits must match) is found.
-- It returns just that booking's service, date, time and status, and can set it to Cancelled.
-- The company chooses how many hours before the appointment customers may still cancel
-- (Online booking settings: data.bk_cancelh; 'off' = customers cannot cancel online; default 2 hours).

create or replace function public.book_cancel(slug text, ref text, phone text, go boolean default false)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s recs; a recs; p text; ap text; h text; hrs int; st timestamp; now_my timestamp := (now() at time zone 'Asia/Kuala_Lumpur');
begin
  select * into s from recs r where r.t = 'set' and coalesce(slug, '') <> '' and r.data ->> 'bk_slug' = slug
    and r.data ->> 'bk_on' = 'true' limit 1;
  if s.id is null then raise exception 'This booking page is not available.'; end if;
  p := right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9);
  if length(p) < 9 or length(btrim(coalesce(ref, ''))) < 2 then raise exception 'Enter your booking number and phone number.'; end if;
  select * into a from recs r where r.co = s.co and r.t = 'appt' and upper(r.data ->> 'no') = upper(btrim(ref))
    and right(regexp_replace(coalesce(r.data ->> 'phone', ''), '\D', '', 'g'), 9) = p limit 1;
  if a.id is null then raise exception 'No booking found with that booking number and phone number.'; end if;
  begin
    st := ((a.data ->> 'date') || ' ' || coalesce(nullif(a.data ->> 'time', ''), '00:00'))::timestamp;
  exception when others then st := null; end;
  h := coalesce(nullif(s.data ->> 'bk_cancelh', ''), '2');
  hrs := case when h ~ '^\d{1,3}$' then h::int else null end;
  if go then
    if coalesce(a.data ->> 'status', '') in ('Cancelled', 'Completed', 'No-show') then
      raise exception 'This booking is already %.', lower(a.data ->> 'status'); end if;
    if hrs is null then raise exception 'Please contact the shop to cancel this booking.'; end if;
    if st is null or st - make_interval(hours => hrs) < now_my then
      raise exception 'It is too late to cancel online. Please contact the shop.'; end if;
    update recs set data = data || jsonb_build_object('status', 'Cancelled', 'cancelBy', 'Customer (online)',
        'cancelAt', to_char(now_my, 'YYYY-MM-DD HH24:MI'), 'u', (extract(epoch from now()) * 1000)::bigint)
      where id = a.id;
    a.data := a.data || jsonb_build_object('status', 'Cancelled');
  end if;
  return jsonb_build_object('no', a.data ->> 'no', 'service', a.data ->> 'service', 'staff', a.data ->> 'staff',
    'date', a.data ->> 'date', 'time', a.data ->> 'time', 'status', a.data ->> 'status',
    'can', hrs is not null and st is not null and st - make_interval(hours => hrs) >= now_my
           and coalesce(a.data ->> 'status', '') not in ('Cancelled', 'Completed', 'No-show'),
    'hours', hrs);
end $$;

revoke all on function public.book_cancel(text, text, text, boolean) from public;
grant execute on function public.book_cancel(text, text, text, boolean) to anon, authenticated;
