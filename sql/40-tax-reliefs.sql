-- Personal tax reliefs on the Tax Estimation page (record type txr): family, medical and disability details of the owner or a partner.
-- Only those who can open that page may read them, also in the change history: an admin, the owner of a demo company,
-- and an accounting firm's owner or accountant for a company they have a log-in for. Other log-ins of the company do not get them.
-- For every other record type the rule is the same as before. No table or data is changed. Safe to run again.
-- After running 13 again, run 18, 34, 37, 39 and then this file; after running 18 again, run 34, 37, 39 and then this file, in this order
-- (they write the same rules in an older form).
create or replace function public.gl_can_read_t(c text, t text) returns boolean
  language sql stable security definer set search_path = public as $$
  select gl_can_read(c) and (gl_admin_on(c) or gl_demo_owns(c)
       or case when t = 'txr' then gl_role(c) in ('editor', 'viewer') and exists
                 (select 1 from firm_staff s where lower(s.email) = gl_email() and s.role in ('owner', 'accountant'))
               else gl_role(c) <> 'clerk'
                 or t = any (array['set','cust','sale','quo','cn','dn','appt','mem','tdo','pur','sup','ptc','exp']) end) $$;
