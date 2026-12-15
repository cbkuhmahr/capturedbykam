create schema cbk_challenge_private;
revoke all on schema cbk_challenge_private from public,anon,authenticated;
create table cbk_challenge_private.attempts (
 id uuid primary key default gen_random_uuid(), device uuid not null, week date not null, source text not null,
 started_at timestamptz not null default clock_timestamp(), nickname text, score integer, captured integer, elapsed_ms integer, submitted_at timestamptz,
 check (score is null or (score between 1 and 2160 and captured between 1 and 8 and elapsed_ms between 0 and 30000 and nickname is not null and submitted_at is not null))
);
alter table cbk_challenge_private.attempts enable row level security;
revoke all on cbk_challenge_private.attempts from public,anon,authenticated;
create index challenge_device_start on cbk_challenge_private.attempts(device,started_at desc);
create index challenge_start on cbk_challenge_private.attempts(started_at);
create index challenge_week_board on cbk_challenge_private.attempts(week,score desc,elapsed_ms) where submitted_at is not null;
create function cbk_challenge_private.week_now() returns date language sql stable set search_path=pg_catalog as $$ select date_trunc('week',now() at time zone 'America/New_York')::date $$;
create function cbk_challenge_private.plan(w date) returns jsonb language sql immutable set search_path=pg_catalog as $$
 with base(i,typ,y,speed) as (values (0,'Taxi',480,95),(1,'Cyclist',445,70),(2,'Sports car',523,145),(3,'Police cruiser',470,105),(4,'Motorcycle',510,126),(5,'Pedestrian',394,38),(6,'City bus',455,68),(7,'Bird',150,112)),
 hash as (select *,md5(w::text||':cbk1:'||i::text) h from base),
 actor as (select *,('x'||substring(h,1,6))::bit(24)::int n,('x'||substring(h,7,4))::bit(16)::int k from hash)
 select jsonb_agg(jsonb_build_object('type',typ,'x',case when i=5 then case when n%2=0 then 300 else 740 end else 110+n%741 end,'y',case when i=5 then 425+k%66 else y end,'v',case when i=5 then 0 else speed*(case when k%2=0 then -1 else 1 end) end,'vy',case when i=5 then case when k%2=0 then -38 else 38 end else 0 end,'color',case when i=2 then '#b83e48' else null end) order by h) from actor
$$;
create function cbk_challenge_private.board_data() returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 with w as (select cbk_challenge_private.week_now() week),
 best as (select distinct on (a.device) a.nickname,a.score,a.captured,a.elapsed_ms,a.submitted_at,a.id from cbk_challenge_private.attempts a,w where a.week=w.week and a.submitted_at is not null order by a.device,a.score desc,a.captured desc,a.elapsed_ms,a.submitted_at,a.id),
 top_scores as (select nickname,score,captured,elapsed_ms from best order by score desc,captured desc,elapsed_ms,submitted_at,id limit 20)
 select jsonb_build_object('week',w.week,'ends_at',((w.week+7)::timestamp at time zone 'America/New_York'),'leaders',coalesce((select jsonb_agg(to_jsonb(t)) from top_scores t),'[]'::jsonb),'players',(select count(*) from best)) from w
$$;
create function cbk_challenge_private.begin_run(p_device uuid,p_source text) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
 declare w date:=cbk_challenge_private.week_now(); run_id uuid;
 begin
 if p_device is null then raise exception 'Device required'; end if;
 perform pg_advisory_xact_lock(87261311);
 if (select count(*) from cbk_challenge_private.attempts where device=p_device and started_at>now()-interval '1 minute')>=4 then raise exception 'Please wait before starting again'; end if;
 if (select count(*) from cbk_challenge_private.attempts where started_at>now()-interval '1 minute')>=200 then raise exception 'Challenge busy; try again shortly'; end if;
 insert into cbk_challenge_private.attempts(device,week,source) values(p_device,w,case when p_source in ('instagram','facebook','tiktok','homepage','share','direct') then p_source else 'direct' end) returning id into run_id;
 return jsonb_build_object('id',run_id,'week',w,'actors',cbk_challenge_private.plan(w));
 end $$;
create function cbk_challenge_private.submit_run(p_id uuid,p_device uuid,p_nickname text,p_shots jsonb,p_elapsed integer) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
 declare a cbk_challenge_private.attempts%rowtype; plan jsonb; sh jsonb; actor jsonb; n text; ms int; prev int:=-250; t double precision; x double precision; y double precision; z double precision; camx double precision; camy double precision; d double precision; dx double precision; dy double precision; v double precision; w double precision; crossing double precision; live boolean; ready boolean; c int:=0; combo int:=0; pts int:=0; hit boolean; nick text:=trim(p_nickname);
 begin
 if p_id is null or p_device is null or nick is null or nick !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{1,15}$' or nick ~* '(fuck|shit|nigg|cunt|bitch|https|www)' then raise exception 'Choose a clean nickname, 2–16 characters'; end if;
 if p_shots is null or jsonb_typeof(p_shots)<>'array' or jsonb_array_length(p_shots) not between 1 and 18 or octet_length(p_shots::text)>8000 or p_elapsed is null or p_elapsed not between 0 and 30000 then raise exception 'Invalid round'; end if;
 select * into a from cbk_challenge_private.attempts where id=p_id and device=p_device for update;
 if not found or a.submitted_at is not null or a.week<>cbk_challenge_private.week_now() or a.started_at<now()-interval '15 minutes' or a.started_at>clock_timestamp()-make_interval(secs=>p_elapsed/1000.0) then raise exception 'Run expired, already submitted, or invalid timing'; end if;
 plan:=cbk_challenge_private.plan(a.week);
 for sh in select value from jsonb_array_elements(p_shots) loop
 if c>=8 or jsonb_typeof(sh)<>'object' or not (sh ?& array['ms','x','y','z']) then raise exception 'Invalid shot sequence'; end if;
 ms:=(sh->>'ms')::int; camx:=(sh->>'x')::double precision; camy:=(sh->>'y')::double precision; z:=(sh->>'z')::double precision;
 if ms is null or ms<prev+250 or ms>p_elapsed or camx is null or camy is null or z is null or not(camx between -1200 and 1200 and camy between -400 and 400 and z between 1 and 3) then raise exception 'Invalid shot timing or camera'; end if;
 prev:=ms; t:=ms/1000.0; actor:=plan->c; n:=actor->>'type'; x:=(actor->>'x')::float8; y:=(actor->>'y')::float8; v:=(actor->>'v')::float8;
 if n='Pedestrian' then w:=y-394+(actor->>'vy')::float8*t; w:=w-floor(w/342)*342; y:=394+least(w,342-w);
 else w:=x+160+v*t; x:=-160+w-floor(w/1280)*1280; end if;
 if n='Pedestrian' then live:=y between 414 and 565; ready:=y between 448 and 515;
 elsif n='Police cruiser' then w:=t-floor(t/1.2)*1.2; live:=w<0.6; ready:=w>0.12 and w<0.46;
 elsif n='Cyclist' then w:=abs(sin(t*9));live:=w>0.15;ready:=w>0.72;
 elsif n='Bird' then w:=sin(t*7+x*0.002);live:=w> -0.35;ready:=w>0.45;
 else crossing:=least(abs(x+140),abs(x-300),abs(x-740),abs(x-1180));live:=crossing<150;ready:=crossing<60; end if;
 y:=y-case n when 'Bird' then 0 when 'Pedestrian' then 52 when 'City bus' then 28 else 20 end;
 dx:=(x-480-camx)*z;dy:=(y-300-camy)*z;d:=sqrt((dx/175)^2+(dy/140)^2);
 hit:=live and d<=1;
 if hit then combo:=combo+1;c:=c+1;pts:=pts+floor((65+35*greatest(0,1-d)+case when ready then 35 else 0 end+case when ready and d<=0.24 then 25 else 0 end)*least(2,1+greatest(0,combo-1)*0.25)+0.5)::int;else combo:=0;end if;
 end loop;
 if pts<=0 or c<1 then raise exception 'Capture at least one assignment';end if;
 if c<8 and jsonb_array_length(p_shots)<18 and p_elapsed<30000 then raise exception 'Finish the round before submitting';end if;
 update cbk_challenge_private.attempts set nickname=nick,score=pts,captured=c,elapsed_ms=p_elapsed,submitted_at=clock_timestamp() where id=p_id;
 return jsonb_build_object('score',pts,'captured',c,'board',cbk_challenge_private.board_data());
 end $$;
-- Only the narrowly scoped private routines are callable; tables are not exposed.
revoke all on all functions in schema cbk_challenge_private from public,anon,authenticated;
grant usage on schema cbk_challenge_private to anon,authenticated;
grant execute on function cbk_challenge_private.board_data(),cbk_challenge_private.begin_run(uuid,text),cbk_challenge_private.submit_run(uuid,uuid,text,jsonb,integer) to anon,authenticated;
create function public.cbk_challenge_board() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select cbk_challenge_private.board_data() $$;
create function public.cbk_challenge_start(p_device uuid,p_source text) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select cbk_challenge_private.begin_run(p_device,p_source) $$;
create function public.cbk_challenge_submit(p_id uuid,p_device uuid,p_nickname text,p_shots jsonb,p_elapsed integer) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select cbk_challenge_private.submit_run(p_id,p_device,p_nickname,p_shots,p_elapsed) $$;
revoke all on function public.cbk_challenge_board(),public.cbk_challenge_start(uuid,text),public.cbk_challenge_submit(uuid,uuid,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.cbk_challenge_board(),public.cbk_challenge_start(uuid,text),public.cbk_challenge_submit(uuid,uuid,text,jsonb,integer) to anon,authenticated;
notify pgrst,'reload schema';