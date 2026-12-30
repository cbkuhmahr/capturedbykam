-- Apply only after backup and release approval. No changes to shop tables.
begin;
create table public.cbk_deliveries (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(name) between 1 and 120),
 token text unique,
 password_hash text,
 next_attempt timestamptz,
 individual boolean not null default true,
 archive boolean not null default true,
 listed boolean not null default false,
 photos jsonb not null default '[]'::jsonb,
 deleting boolean not null default false,
 revision integer not null default 0,
 created_at timestamptz not null default now(),
 check (not deleting or token is null)
);
alter table public.cbk_deliveries enable row level security;
revoke all on public.cbk_deliveries from public, anon, authenticated;
grant select,insert,update,delete on public.cbk_deliveries to service_role;
insert into storage.buckets(id,name,public,allowed_mime_types)
values ('cbk-delivery','cbk-delivery',false,array['image/jpeg']);
commit;
