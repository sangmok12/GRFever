create table public.gr_schools(id text primary key,name text not null,province text not null,district text not null,level text not null check(level in ('초등학교','중학교','고등학교')),address text not null,source_date date not null);
create index gr_schools_area on public.gr_schools(province,district,level);
create table public.gr_players(token_hash text primary key,created_at timestamptz not null default now(),ip_hash text not null);
create table public.gr_runs(id uuid primary key default gen_random_uuid(),token_hash text not null references public.gr_players(token_hash),school_id text not null references public.gr_schools(id),seed bigint not null,started_at timestamptz not null default now(),submitted_at timestamptz,score integer not null default 0 check(score between 0 and 100000),hits integer not null default 0 check(hits between 0 and 2000),closed boolean not null default false);
create index gr_runs_player_time on public.gr_runs(token_hash,started_at desc);
create table public.gr_school_scores(school_id text not null references public.gr_schools(id),week date not null,score bigint not null default 0,hits bigint not null default 0,runs bigint not null default 0,primary key(school_id,week));
create index gr_scores_week on public.gr_school_scores(week,score desc);
alter table public.gr_schools enable row level security;
alter table public.gr_players enable row level security;
alter table public.gr_runs enable row level security;
alter table public.gr_school_scores enable row level security;
revoke all on public.gr_players,public.gr_runs from anon,authenticated;
revoke all on public.gr_schools,public.gr_school_scores from anon,authenticated;
grant select on public.gr_schools,public.gr_school_scores to anon,authenticated;
create policy school_directory_public on public.gr_schools for select to anon,authenticated using(true);
create policy school_scores_public on public.gr_school_scores for select to anon,authenticated using(true);
grant all on public.gr_schools,public.gr_players,public.gr_runs,public.gr_school_scores to service_role;
create function public.gr_begin(p_token text,p_ip text,p_school text,p_seed bigint) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.gr_runs;begin
 perform pg_advisory_xact_lock(hashtext(p_token));
 if not exists(select 1 from public.gr_schools where id=p_school) then raise exception '학교를 목록에서 선택해주세요';end if;
 if (select count(*) from public.gr_runs where token_hash=p_token and started_at>now()-interval '1 minute')>=12 then raise exception '잠시 후 다시 시작해주세요';end if;
 if not exists(select 1 from public.gr_players where token_hash=p_token) and (select count(*) from public.gr_players where ip_hash=p_ip and created_at>now()-interval '1 hour')>=300 then raise exception '요청이 많습니다. 잠시 후 다시 시도해주세요';end if;
 insert into public.gr_players(token_hash,ip_hash) values(p_token,p_ip) on conflict do nothing;
 update public.gr_runs set closed=true where token_hash=p_token and closed=false;
 insert into public.gr_runs(token_hash,school_id,seed) values(p_token,p_school,p_seed) returning * into r;
 return jsonb_build_object('id',r.id,'seed',r.seed,'startedAt',r.started_at);
end$$;
revoke all on function public.gr_begin(text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.gr_begin(text,text,text,bigint) to service_role;
create function public.gr_commit(p_id uuid,p_token text,p_score integer,p_hits integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.gr_runs;w date;begin
 select * into r from public.gr_runs where id=p_id and token_hash=p_token for update;
 if not found then raise exception '경기 정보가 없습니다';end if;
 if r.submitted_at is not null then return jsonb_build_object('score',r.score,'hits',r.hits,'duplicate',true);end if;
 if r.closed then raise exception '이미 종료된 경기입니다';end if;
 if p_score<0 or p_score>100000 or p_hits<0 or p_hits>2000 then raise exception '점수가 올바르지 않습니다';end if;
 w:=date_trunc('week',r.started_at at time zone 'Asia/Seoul')::date;
 update public.gr_runs set submitted_at=now(),score=p_score,hits=p_hits,closed=true where id=p_id;
 insert into public.gr_school_scores(school_id,week,score,hits,runs) values(r.school_id,w,p_score,p_hits,1) on conflict(school_id,week) do update set score=gr_school_scores.score+excluded.score,hits=gr_school_scores.hits+excluded.hits,runs=gr_school_scores.runs+1;
 return jsonb_build_object('score',p_score,'hits',p_hits,'duplicate',false,'week',w);
end$$;
revoke all on function public.gr_commit(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.gr_commit(uuid,text,integer,integer) to service_role;
create function public.gr_rankings(p_school text) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare own public.gr_schools;w date:=date_trunc('week',now() at time zone 'Asia/Seoul')::date;g text;groups jsonb:='[]';item jsonb;begin
 select * into own from public.gr_schools where id=p_school;
 if not found then raise exception '학교 정보가 없습니다';end if;
 foreach g in array array['local-level','local-all','national-level','national-all'] loop
 with pool as(select s.id,s.name,s.level,s.province,s.district,coalesce(c.score,0) score,coalesce(c.hits,0) hits from public.gr_schools s left join public.gr_school_scores c on c.school_id=s.id and c.week=w where (g not in ('local-level','local-all') or (s.province=own.province and s.district=own.district)) and (g not in ('local-level','national-level') or s.level=own.level)),
 ranked as(select *,case when score>0 then rank() over(order by score desc) end rank from pool),me as(select * from ranked where id=p_school),toprows as(select * from ranked order by score desc,name,id limit 8),rivals as(select * from ranked where id<>p_school order by abs(score-(select score from me)),name,id limit 4)
 select jsonb_build_object('id',g,'rank',(select rank from me),'total',(select count(*) from pool),'score',(select score from me),'gap',coalesce((select min(score) from pool where score>(select score from me))-(select score from me),0),'leaderboard',coalesce((select jsonb_agg(to_jsonb(t)) from toprows t),'[]'::jsonb),'rivals',coalesce((select jsonb_agg(to_jsonb(t)) from rivals t),'[]'::jsonb)) into item;
 groups:=groups||jsonb_build_array(item);
 end loop;
 return jsonb_build_object('school',to_jsonb(own),'week',w,'groups',groups);
end$$;
revoke all on function public.gr_rankings(text) from public;
grant execute on function public.gr_rankings(text) to anon,authenticated,service_role;
