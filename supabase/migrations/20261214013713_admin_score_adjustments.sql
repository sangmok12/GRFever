alter table public.gr_school_scores add column play_score bigint not null default 0 check(play_score>=0),add column manual_score bigint not null default 0;
update public.gr_school_scores set play_score=score;
create table public.gr_score_adjustments(id uuid primary key default gen_random_uuid(),request_id uuid unique not null,school_id text not null references public.gr_schools(id),week date not null,amount bigint not null check(amount<>0 and abs(amount)<=100000000),reason text not null check(length(trim(reason)) between 3 and 200),admin_id uuid not null references public.gr_admin_accounts(id),before_score bigint not null,after_score bigint not null,created_at timestamptz not null default now(),reverted_at timestamptz,reverted_by uuid references public.gr_admin_accounts(id),revert_reason text);
create index gr_score_adjustments_school_week on public.gr_score_adjustments(school_id,week,created_at desc);
alter table public.gr_score_adjustments enable row level security;
revoke all on public.gr_score_adjustments from public,anon,authenticated;
grant all on public.gr_score_adjustments to service_role;
create function public.gr_admin_scores(p_session text,p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid:=public.gr_admin_actor(p_session);sid text:=p_data->>'schoolId';w date;sc public.gr_school_scores;a public.gr_score_adjustments;amount bigint;reason text;request_id uuid;result jsonb;target_score bigint;
begin
 if p_action not in('view','apply','revert') or p_action is null then raise exception '점수 조정 작업 오류';end if;
 if p_action='revert' then
  select * into a from public.gr_score_adjustments where id=(p_data->>'adjustmentId')::uuid;
  if not found then raise exception '점수 조정 내역을 찾을 수 없습니다';end if;sid:=a.school_id;w:=a.week;
 else w:=(p_data->>'week')::date;end if;
 if sid is null or sid !~ '^B[0-9]{9}$' or not exists(select 1 from public.gr_schools where id=sid) or w is null or extract(isodow from w)<>1 or w>date_trunc('week',now() at time zone 'Asia/Seoul')::date then raise exception '공식 학교와 유효한 주차를 선택해주세요';end if;
 if p_action='view' then
  return jsonb_build_object('schoolId',sid,'week',w,'name',(select name from public.gr_schools where id=sid),'score',coalesce((select score from public.gr_school_scores where school_id=sid and week=w),0),'playScore',coalesce((select play_score from public.gr_school_scores where school_id=sid and week=w),0),'manualScore',coalesce((select manual_score from public.gr_school_scores where school_id=sid and week=w),0),'finalized',exists(select 1 from public.gr_week_closures where week=w),'history',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id) from(select d.id,d.request_id,d.amount,d.reason,d.before_score,d.after_score,d.created_at,d.reverted_at,d.revert_reason,u.username as admin_name,v.username as reverted_by from public.gr_score_adjustments d join public.gr_admin_accounts u on u.id=d.admin_id left join public.gr_admin_accounts v on v.id=d.reverted_by where d.school_id=sid and d.week=w order by d.created_at desc,d.id limit 100)x),'[]'::jsonb));
 end if;
 reason:=trim(coalesce(p_data->>'reason',''));if length(reason) not between 3 and 200 then raise exception '3~200자의 변경 사유를 입력해주세요';end if;
 perform pg_advisory_xact_lock(hashtext('gr-week:'||w::text));
 if p_action='apply' then
  if jsonb_typeof(p_data->'amount')<>'number' or (p_data->>'amount')!~ '^-?[0-9]+$' then raise exception '정수 점수를 입력해주세요';end if;
  amount:=(p_data->>'amount')::bigint;if amount=0 or abs(amount)>100000000 then raise exception '조정 범위는 ±100,000,000점입니다';end if;
  request_id:=(p_data->>'requestId')::uuid;if request_id is null then raise exception '요청 ID가 필요합니다';end if;
  -- Serialize retries, including accidental cross-school reuse of a request ID.
  perform pg_advisory_xact_lock(hashtext('gr-score-request:'||request_id::text));
  select * into a from public.gr_score_adjustments d where d.request_id=gr_admin_scores.request_id;
  if found then
   if a.school_id<>sid or a.week<>w or a.amount<>amount or a.reason<>reason or a.admin_id<>actor then raise exception '다른 내용의 요청 ID가 이미 사용되었습니다';end if;
   return jsonb_build_object('adjustmentId',a.id,'duplicate',true);
  end if;
 else
  select * into a from public.gr_score_adjustments where id=(p_data->>'adjustmentId')::uuid for update;
  if a.reverted_at is not null then return jsonb_build_object('adjustmentId',a.id,'duplicate',true);end if;
  amount:=-a.amount;
 end if;
 insert into public.gr_school_scores(school_id,week) values(sid,w) on conflict do nothing;
 select * into sc from public.gr_school_scores where school_id=sid and week=w for update;
 target_score:=sc.play_score+sc.manual_score+amount;
 if target_score<0 then raise exception '결과 점수가 0 미만입니다. 감점 내역을 먼저 취소하거나 점수를 확인해주세요';end if;
 if target_score>9000000000000 then raise exception '총점 한도를 초과합니다';end if;
 update public.gr_school_scores set manual_score=manual_score+amount,score=target_score where school_id=sid and week=w;
 if p_action='apply' then
  insert into public.gr_score_adjustments(request_id,school_id,week,amount,reason,admin_id,before_score,after_score) values(request_id,sid,w,amount,reason,actor,sc.score,target_score) returning * into a;
 else update public.gr_score_adjustments set reverted_at=now(),reverted_by=actor,revert_reason=reason where id=a.id;end if;
 if exists(select 1 from public.gr_week_closures where week=w) then perform public.gr_close_week(w,true);end if;
 insert into public.gr_admin_audit(admin_id,action,target,detail) values(actor,case when p_action='apply' then 'score_adjust' else 'score_revert' end,sid,jsonb_build_object('adjustmentId',a.id,'week',w,'amount',amount,'reason',reason,'beforeScore',sc.score,'afterScore',target_score));
 return jsonb_build_object('adjustmentId',a.id,'score',target_score,'amount',amount,'duplicate',false);
end$$;
revoke all on function public.gr_admin_scores(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.gr_admin_scores(text,text,jsonb) to service_role;

create or replace function public.gr_admin_action(p_session text,p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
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
  update public.gr_school_scores set play_score=greatest(0,play_score+delta*r.score),score=greatest(0,greatest(0,play_score+delta*r.score)+manual_score),hits=greatest(0,hits+delta*r.hits),runs=greatest(0,runs+delta) where school_id=r.school_id and week=w;
  update public.gr_runs set excluded=exclude_run where id=r.id;
  if exists(select 1 from public.gr_week_closures where week=w) then perform public.gr_close_week(w,true);end if;
 else raise exception '지원하지 않는 관리 기능';end if;
 insert into public.gr_admin_audit(admin_id,action,target,detail) values(actor,p_action,coalesce(p_data->>'schoolId',p_data->>'runId',p_data->>'week','game'),p_data);
 return coalesce(result,'{}'::jsonb);
end$$;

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
 insert into public.gr_school_scores(school_id,week,score,play_score,hits,runs) values(r.school_id,w,p_score,p_score,p_hits,1) on conflict(school_id,week) do update set play_score=gr_school_scores.play_score+excluded.play_score,score=greatest(0,gr_school_scores.play_score+excluded.play_score+gr_school_scores.manual_score),hits=gr_school_scores.hits+excluded.hits,runs=gr_school_scores.runs+1;
 return jsonb_build_object('score',p_score,'hits',p_hits,'duplicate',false,'week',w);
end$$;
