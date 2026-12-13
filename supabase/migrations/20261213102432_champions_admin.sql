-- Privileged operations are reachable only through the Edge Function's server key.
create table public.gr_admin_accounts(id uuid primary key default gen_random_uuid(),username text unique not null check(username ~ '^[a-z0-9_]{3,32}$'),password_hash text not null,active boolean not null default true,created_at timestamptz not null default now());
create table public.gr_admin_sessions(token_hash text primary key,admin_id uuid not null references public.gr_admin_accounts(id),expires_at timestamptz not null default now()+interval '8 hours');
create table public.gr_admin_attempts(id bigint generated always as identity primary key,username text not null,ip_hash text not null,created_at timestamptz not null default now());
create index gr_admin_attempt_window on public.gr_admin_attempts(ip_hash,created_at desc);
create table public.gr_ops_settings(id boolean primary key default true check(id),maintenance boolean not null default false,message text not null default '잠시 점검 중입니다. 곧 다시 만나요!');
insert into public.gr_ops_settings(id) values(true);
create table public.gr_school_identity(school_id text primary key references public.gr_schools(id),logo_path text,updated_at timestamptz not null default now());
create table public.gr_week_closures(week date primary key,closed_at timestamptz not null default now(),revision integer not null default 1);
create table public.gr_awards(week date not null,kind text not null check(kind in ('national-all','national-level','local-all','local-level')),province text not null default '',district text not null default '',level text not null default '',school_id text not null references public.gr_schools(id),score bigint not null check(score>0),active boolean not null default true,primary key(week,kind,province,district,level,school_id));
create index gr_awards_school on public.gr_awards(school_id,week desc) where active;
create table public.gr_admin_audit(id bigint generated always as identity primary key,admin_id uuid references public.gr_admin_accounts(id),action text not null,target text not null,detail jsonb not null default '{}',created_at timestamptz not null default now());
create table public.gr_ops_errors(id bigint generated always as identity primary key,action text not null,created_at timestamptz not null default now());
alter table public.gr_runs add column excluded boolean not null default false;
do $$declare t text;begin foreach t in array array['gr_admin_accounts','gr_admin_sessions','gr_admin_attempts','gr_ops_settings','gr_school_identity','gr_week_closures','gr_awards','gr_admin_audit','gr_ops_errors'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);execute format('grant all on public.%I to service_role',t);end loop;end$$;
grant usage,select on all sequences in schema public to service_role;

create function public.gr_admin_login(p_username text,p_password_hash text,p_ip text,p_session text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.gr_admin_accounts;begin
 if p_username !~ '^[a-z0-9_]{3,32}$' or p_password_hash !~ '^[a-f0-9]{64}$' or p_session !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','아이디 또는 비밀번호를 확인해주세요');end if;
 perform pg_advisory_xact_lock(hashtext('gr-admin-login:'||p_ip));
 if (select count(*) from public.gr_admin_attempts where created_at>now()-interval '15 minutes' and ip_hash=p_ip)>=6 or (select count(*) from public.gr_admin_attempts where created_at>now()-interval '15 minutes' and username=p_username)>=30 then return jsonb_build_object('error','로그인 시도가 많습니다. 15분 후 다시 시도해주세요');end if;
 insert into public.gr_admin_attempts(username,ip_hash) values(p_username,p_ip);
 select * into a from public.gr_admin_accounts where username=p_username and active;
 if not found then perform extensions.crypt(p_password_hash,extensions.gen_salt('bf',12));return jsonb_build_object('error','아이디 또는 비밀번호를 확인해주세요');end if;
 if extensions.crypt(p_password_hash,a.password_hash)<>a.password_hash then return jsonb_build_object('error','아이디 또는 비밀번호를 확인해주세요');end if;
 insert into public.gr_admin_sessions(token_hash,admin_id) values(p_session,a.id);
 insert into public.gr_admin_audit(admin_id,action,target) values(a.id,'login',a.username);
 return jsonb_build_object('username',a.username,'expiresAt',now()+interval '8 hours');
end$$;

create function public.gr_admin_actor(p_session text) returns uuid language plpgsql stable security invoker set search_path='' as $$declare actor uuid;begin
 select a.id into actor from public.gr_admin_sessions s join public.gr_admin_accounts a on a.id=s.admin_id where s.token_hash=p_session and s.expires_at>now() and a.active;
 if actor is null then raise exception '관리자 로그인이 필요합니다' using errcode='28000';end if;return actor;end$$;

create function public.gr_close_week(p_week date,p_revise boolean default false) returns jsonb language plpgsql security invoker set search_path='' as $$declare current_week date:=date_trunc('week',now() at time zone 'Asia/Seoul')::date;n integer;begin
 if extract(isodow from p_week)<>1 or p_week>=current_week or now()<(current_week::timestamp at time zone 'Asia/Seoul')+interval '20 minutes' then raise exception '마감 가능한 지난 주차를 선택해주세요';end if;
 perform pg_advisory_xact_lock(hashtext('gr-week:'||p_week::text));
 if exists(select 1 from public.gr_week_closures where week=p_week) and not p_revise then return jsonb_build_object('alreadyClosed',true);end if;
 update public.gr_awards set active=false where week=p_week;
 with base as(select s.id,s.province,s.district,s.level,c.score from public.gr_school_scores c join public.gr_schools s on s.id=c.school_id where c.week=p_week and c.score>0),
 scoped as(select id,'national-all'::text kind,''::text province,''::text district,''::text level,score from base union all select id,'national-level','','',level,score from base union all select id,'local-all',province,district,'',score from base union all select id,'local-level',province,district,level,score from base),
 ranked as(select *,rank() over(partition by kind,province,district,level order by score desc) place from scoped)
 insert into public.gr_awards(week,kind,province,district,level,school_id,score) select p_week,kind,province,district,level,id,score from ranked where place=1
 on conflict(week,kind,province,district,level,school_id) do update set score=excluded.score,active=true;
 get diagnostics n=row_count;
 insert into public.gr_week_closures(week) values(p_week) on conflict(week) do update set revision=gr_week_closures.revision+1;
 return jsonb_build_object('week',p_week,'awards',n);
end$$;
create function public.gr_close_all_weeks() returns void language plpgsql security invoker set search_path='' as $$declare w date;begin
 for w in select distinct week from public.gr_school_scores where week<date_trunc('week',now() at time zone 'Asia/Seoul')::date and week not in(select week from public.gr_week_closures) loop perform public.gr_close_week(w);end loop;
end$$;

create function public.gr_champions(p_school text default null) returns jsonb language sql stable security invoker set search_path='' as $$
 with prev as(select (date_trunc('week',now() at time zone 'Asia/Seoul')::date-7) week),own as(select * from public.gr_schools where id=p_school),
 wins as(select a.*,s.name,s.level as school_level,s.province as school_province,s.district as school_district,i.logo_path from public.gr_awards a join public.gr_schools s on s.id=a.school_id left join public.gr_school_identity i on i.school_id=a.school_id where a.active),
 current_wins as(select * from wins where week=(select week from prev))
 select jsonb_build_object('week',(select week from prev),'closed',exists(select 1 from public.gr_week_closures where week=(select week from prev)),
 'champions',coalesce((select jsonb_agg(to_jsonb(w) order by w.school_id) from current_wins w where kind='national-all'),'[]'::jsonb),
 'localChampions',coalesce((select jsonb_agg(to_jsonb(w) order by w.school_id) from current_wins w where kind='local-level' and province=(select province from own) and district=(select district from own) and level=(select level from own)),'[]'::jsonb),
 'school',coalesce((select jsonb_build_object('schoolId',o.id,'logoPath',i.logo_path,'nationalWins',(select count(*) from wins where school_id=o.id and kind='national-all'),'totalWins',(select count(*) from wins where school_id=o.id),'trophies',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from wins where school_id=o.id order by week desc,kind limit 40)t),'[]'::jsonb)) from own o left join public.gr_school_identity i on i.school_id=o.id),'null'::jsonb),
 'settings',(select jsonb_build_object('maintenance',maintenance,'message',message) from public.gr_ops_settings where id));
$$;

create function public.gr_admin_action(p_session text,p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid:=public.gr_admin_actor(p_session);r public.gr_runs;w date;exclude_run boolean;delta integer;reason text;result jsonb;logo text;begin
 if p_action='logout' then delete from public.gr_admin_sessions where token_hash=p_session;return '{}';end if;
 if p_action='dashboard' then return jsonb_build_object('username',(select username from public.gr_admin_accounts where id=actor),
 'settings',(select to_jsonb(s) from public.gr_ops_settings s where id),
 'stats',(select jsonb_build_object('schools',count(*) filter(where score>0),'score',coalesce(sum(score),0),'hits',coalesce(sum(hits),0),'runs',coalesce(sum(runs),0)) from public.gr_school_scores where week=date_trunc('week',now() at time zone 'Asia/Seoul')::date),
 'errors24h',(select count(*) from public.gr_ops_errors where created_at>now()-interval '24 hours'),
 'weeks',coalesce((select jsonb_agg(to_jsonb(x)) from(select c.week,count(*) as schools,sum(score) as score,cl.closed_at,cl.revision from public.gr_school_scores c left join public.gr_week_closures cl on cl.week=c.week group by c.week,cl.closed_at,cl.revision order by c.week desc limit 20)x),'[]'::jsonb),
 'logos',coalesce((select jsonb_agg(to_jsonb(x)) from(select i.*,s.name from public.gr_school_identity i join public.gr_schools s on s.id=i.school_id order by i.updated_at desc limit 100)x),'[]'::jsonb),
 'audit',coalesce((select jsonb_agg(to_jsonb(x)) from(select id,action,target,detail,created_at from public.gr_admin_audit order by id desc limit 50)x),'[]'::jsonb));end if;
 if p_action='runs' then return coalesce((select jsonb_agg(to_jsonb(x)) from(select r.id,r.school_id,s.name,r.started_at,r.score,r.hits,r.excluded from public.gr_runs r join public.gr_schools s on s.id=r.school_id where r.submitted_at is not null and (coalesce(p_data->>'schoolId','')='' or r.school_id=p_data->>'schoolId') and (coalesce(p_data->>'week','')='' or date_trunc('week',r.started_at at time zone 'Asia/Seoul')::date=(p_data->>'week')::date) order by r.score desc,r.started_at desc limit 100)x),'[]'::jsonb);end if;
 if p_action='settings' then
  if jsonb_typeof(p_data->'maintenance')<>'boolean' or length(p_data->>'message') not between 1 and 160 then raise exception '점검 설정을 확인해주세요';end if;
  update public.gr_ops_settings set maintenance=(p_data->>'maintenance')::boolean,message=p_data->>'message' where id;
 elsif p_action='logo' then
  logo:=p_data->>'path';if logo is not null and logo !~ '^B[0-9]{9}/[a-f0-9-]+\.(webp|png|jpg)$' then raise exception '로고 경로 오류';end if;
  insert into public.gr_school_identity(school_id,logo_path) values(p_data->>'schoolId',logo) on conflict(school_id) do update set logo_path=excluded.logo_path,updated_at=now();
 elsif p_action='close' then result:=public.gr_close_week((p_data->>'week')::date);
 elsif p_action='moderate' then
  reason:=trim(coalesce(p_data->>'reason',''));if length(reason) not between 3 and 200 or jsonb_typeof(p_data->'excluded')<>'boolean' then raise exception '3자 이상의 사유와 처리 상태가 필요합니다';end if;
  select date_trunc('week',started_at at time zone 'Asia/Seoul')::date into w from public.gr_runs where id=(p_data->>'runId')::uuid;
  if w is null then raise exception '경기를 찾을 수 없습니다';end if;
  perform pg_advisory_xact_lock(hashtext('gr-week:'||w::text));
  select * into r from public.gr_runs where id=(p_data->>'runId')::uuid for update;
  if r.submitted_at is null then raise exception '제출된 경기만 처리할 수 있습니다';end if;
  exclude_run:=(p_data->>'excluded')::boolean;
  if r.excluded=exclude_run then return jsonb_build_object('unchanged',true);end if;
  delta:=case when exclude_run then -1 else 1 end;
  update public.gr_school_scores set score=greatest(0,score+delta*r.score),hits=greatest(0,hits+delta*r.hits),runs=greatest(0,runs+delta) where school_id=r.school_id and week=w;
  update public.gr_runs set excluded=exclude_run where id=r.id;
  if exists(select 1 from public.gr_week_closures where week=w) then perform public.gr_close_week(w,true);end if;
 else raise exception '지원하지 않는 관리 기능';end if;
 insert into public.gr_admin_audit(admin_id,action,target,detail) values(actor,p_action,coalesce(p_data->>'schoolId',p_data->>'runId',p_data->>'week','game'),p_data);
 return coalesce(result,'{}'::jsonb);
end$$;

-- Server-key-only access: no anonymous administrator or session data endpoints.
revoke all on function public.gr_admin_login(text,text,text,text),public.gr_admin_actor(text),public.gr_close_week(date,boolean),public.gr_close_all_weeks(),public.gr_champions(text),public.gr_admin_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.gr_admin_login(text,text,text,text),public.gr_admin_actor(text),public.gr_close_week(date,boolean),public.gr_close_all_weeks(),public.gr_champions(text),public.gr_admin_action(text,text,jsonb) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('gr-school-logos','gr-school-logos',true,150000,array['image/png','image/jpeg','image/webp']) on conflict(id) do nothing;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('gr-weekly-champions','20 15 * * 0','select public.gr_close_all_weeks()');
-- Includes real historical scores already present, without inventing winners.
select public.gr_close_all_weeks();

create or replace function public.gr_commit(p_id uuid,p_token text,p_score integer,p_hits integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.gr_runs;w date;begin
 select * into r from public.gr_runs where id=p_id and token_hash=p_token for update;
 if not found then raise exception '경기 정보가 없습니다';end if;
 if r.submitted_at is not null then return jsonb_build_object('score',r.score,'hits',r.hits,'duplicate',true);end if;
 if r.closed then raise exception '이미 종료된 경기입니다';end if;
 if p_score<0 or p_score>100000 or p_hits<0 or p_hits>2000 then raise exception '점수가 올바르지 않습니다';end if;
 w:=date_trunc('week',r.started_at at time zone 'Asia/Seoul')::date;
 perform pg_advisory_xact_lock(hashtext('gr-week:'||w::text));
 if exists(select 1 from public.gr_week_closures where week=w) then raise exception '마감된 주차의 경기입니다';end if;
 update public.gr_runs set submitted_at=now(),score=p_score,hits=p_hits,closed=true where id=p_id;
 insert into public.gr_school_scores(school_id,week,score,hits,runs) values(r.school_id,w,p_score,p_hits,1) on conflict(school_id,week) do update set score=gr_school_scores.score+excluded.score,hits=gr_school_scores.hits+excluded.hits,runs=gr_school_scores.runs+1;
 return jsonb_build_object('score',p_score,'hits',p_hits,'duplicate',false,'week',w);
end$$;
