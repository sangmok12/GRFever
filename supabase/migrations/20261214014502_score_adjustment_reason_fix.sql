-- Avoid collision between the reason column and the local reason value.
create or replace function public.gr_admin_scores(p_session text,p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid:=public.gr_admin_actor(p_session);sid text:=p_data->>'schoolId';w date;sc public.gr_school_scores;a public.gr_score_adjustments;amount bigint;v_reason text;req_id uuid;result jsonb;target_score bigint;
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
 v_reason:=trim(coalesce(p_data->>'reason',''));if length(v_reason) not between 3 and 200 then raise exception '3~200자의 변경 사유를 입력해주세요';end if;
 perform pg_advisory_xact_lock(hashtext('gr-week:'||w::text));
 if p_action='apply' then
  if jsonb_typeof(p_data->'amount')<>'number' or (p_data->>'amount')!~ '^-?[0-9]+$' then raise exception '정수 점수를 입력해주세요';end if;
  amount:=(p_data->>'amount')::bigint;if amount=0 or abs(amount)>100000000 then raise exception '조정 범위는 ±100,000,000점입니다';end if;
  req_id:=(p_data->>'requestId')::uuid;if req_id is null then raise exception '요청 ID가 필요합니다';end if;
  -- Serialize retries, including accidental cross-school reuse of a request ID.
  perform pg_advisory_xact_lock(hashtext('gr-score-request:'||req_id::text));
  select * into a from public.gr_score_adjustments d where d.request_id=req_id;
  if found then
   if a.school_id<>sid or a.week<>w or a.amount<>amount or a.reason<>v_reason or a.admin_id<>actor then raise exception '다른 내용의 요청 ID가 이미 사용되었습니다';end if;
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
  insert into public.gr_score_adjustments(request_id,school_id,week,amount,reason,admin_id,before_score,after_score) values(req_id,sid,w,amount,v_reason,actor,sc.score,target_score) returning * into a;
 else update public.gr_score_adjustments set reverted_at=now(),reverted_by=actor,revert_reason=v_reason where id=a.id;end if;
 if exists(select 1 from public.gr_week_closures where week=w) then perform public.gr_close_week(w,true);end if;
 insert into public.gr_admin_audit(admin_id,action,target,detail) values(actor,case when p_action='apply' then 'score_adjust' else 'score_revert' end,sid,jsonb_build_object('adjustmentId',a.id,'week',w,'amount',amount,'reason',v_reason,'beforeScore',sc.score,'afterScore',target_score));
 return jsonb_build_object('adjustmentId',a.id,'score',target_score,'amount',amount,'duplicate',false);
end$$;
revoke all on function public.gr_admin_scores(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.gr_admin_scores(text,text,jsonb) to service_role;

