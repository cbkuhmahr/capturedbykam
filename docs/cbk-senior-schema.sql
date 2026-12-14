-- Review and apply to a staging database before production. No public access.
begin;
create table public.cbk_senior_reservations (
 id uuid primary key,
 mode text not null check (mode in ('test','live')),
 status text not null default 'held' check (status in ('held','paid','expired','refunded','scheduled','completed','delivered','cancelled')),
 customer_name text not null, senior_name text not null, school text, email text not null, phone text not null, minor boolean not null,
 preferred_date date not null, notes text,
 terms_version text not null check (terms_version='2026-12-14'), accepted_at timestamptz not null default now(),
 stripe_session_id text unique, payment_intent text unique,
 paid_at timestamptz, scheduled_date date, delivered_at timestamptz, delay_notice_at timestamptz, refund_requested_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.cbk_senior_reservations enable row level security;
revoke all on public.cbk_senior_reservations from anon, authenticated, public;
grant select,insert,update on public.cbk_senior_reservations to service_role;
-- Serialize holds across simultaneous requests; never release from wall-clock alone.
-- Expire only after Stripe confirms session expired, or after verified no session exists.
create function public.cbk_senior_hold(p_id uuid,p_mode text,p_name text,p_senior text,p_school text,p_email text,p_phone text,p_minor boolean,p_date date,p_notes text)
returns uuid language plpgsql security invoker set search_path = '' as $$
begin
 if p_mode not in ('test','live') then raise exception 'invalid mode'; end if;
 perform pg_advisory_xact_lock(hashtext('cbk-senior-2027-'||p_mode));
 if p_mode='live' and (now() at time zone 'America/New_York')::date > date '2026-12-31' then return null; end if;
 if (select count(*) from public.cbk_senior_reservations where mode=p_mode and status in ('held','paid','scheduled','completed','delivered','cancelled','refunded')) >= 20 then return null; end if;
 insert into public.cbk_senior_reservations(id,mode,customer_name,senior_name,school,email,phone,minor,preferred_date,notes,terms_version)
 values(p_id,p_mode,p_name,p_senior,p_school,p_email,p_phone,p_minor,p_date,p_notes,'2026-12-14');
 return p_id;
end $$;
revoke all on function public.cbk_senior_hold(uuid,text,text,text,text,text,text,boolean,date,text) from public,anon,authenticated;
grant execute on function public.cbk_senior_hold(uuid,text,text,text,text,text,text,boolean,date,text) to service_role;
commit;