-- Privileged integration regression. All changes and synthetic winners roll back.
begin;
do $test$
declare actor uuid;sess text:=encode(extensions.gen_random_bytes(32),'hex');req uuid:=gen_random_uuid();a jsonb;d jsonb;rid uuid;pid text:=encode(extensions.gen_random_bytes(32),'hex');blocked boolean:=false;
begin
 insert into public.gr_admin_accounts(username,password_hash) values('test_'||substr(replace(gen_random_uuid()::text,'-',''),1,12),'unused-for-ledger-test') returning id into actor;
 insert into public.gr_admin_sessions(token_hash,admin_id) values(sess,actor);
 assert not has_function_privilege('anon','public.gr_admin_scores(text,text,jsonb)','execute');assert not has_table_privilege('authenticated','public.gr_score_adjustments','select');
 begin perform public.gr_admin_scores(repeat('0',64),'view','{}');exception when sqlstate '28000' then blocked:=true;end;assert blocked;
 insert into public.gr_school_scores(school_id,week,score,play_score,hits,runs) values('B000002124','2000-01-03',100,100,10,1),('B000009633','2000-01-03',180,180,20,2);
 perform public.gr_close_week('2000-01-03');
 a:=public.gr_admin_scores(sess,'apply',jsonb_build_object('schoolId','B000002124','week','2000-01-03','amount',200,'reason','회귀 검증 가점','requestId',req));
 assert (a->>'score')::bigint=300;
 d:=public.gr_admin_scores(sess,'view','{"schoolId":"B000002124","week":"2000-01-03"}');assert (d->>'playScore')::bigint=100;assert (d->>'manualScore')::bigint=200;
 assert (select hits=10 and runs=1 from public.gr_school_scores where school_id='B000002124' and week='2000-01-03');
 assert exists(select 1 from public.gr_awards where week='2000-01-03' and kind='national-all' and school_id='B000002124' and active);
 d:=public.gr_admin_scores(sess,'apply',jsonb_build_object('schoolId','B000002124','week','2000-01-03','amount',200,'reason','회귀 검증 가점','requestId',req));assert (d->>'duplicate')::boolean;assert (select score=300 from public.gr_school_scores where school_id='B000002124' and week='2000-01-03');
 blocked:=false;begin perform public.gr_admin_scores(sess,'apply',jsonb_build_object('schoolId','B000002124','week','2000-01-03','amount',201,'reason','회귀 검증 가점','requestId',req));exception when others then blocked:=true;end;assert blocked;
 perform public.gr_admin_scores(sess,'revert',jsonb_build_object('adjustmentId',a->>'adjustmentId','reason','회귀 검증 취소'));
 assert (select score=100 and play_score=100 and manual_score=0 from public.gr_school_scores where school_id='B000002124' and week='2000-01-03');
 assert exists(select 1 from public.gr_awards where week='2000-01-03' and kind='national-all' and school_id='B000009633' and active);
 d:=public.gr_admin_scores(sess,'revert',jsonb_build_object('adjustmentId',a->>'adjustmentId','reason','회귀 검증 취소'));assert (d->>'duplicate')::boolean;
 blocked:=false;begin perform public.gr_admin_scores(sess,'apply',jsonb_build_object('schoolId','B000002124','week','2000-01-03','amount',-101,'reason','과도한 감점 검증','requestId',gen_random_uuid()));exception when others then blocked:=true;end;assert blocked;
 a:=public.gr_admin_scores(sess,'apply',jsonb_build_object('schoolId','B000002124','week','2000-01-03','amount',-40,'reason','정상 감점 검증','requestId',gen_random_uuid()));
 assert (select score=60 and play_score=100 and manual_score=-40 from public.gr_school_scores where school_id='B000002124' and week='2000-01-03');
 perform public.gr_admin_scores(sess,'revert',jsonb_build_object('adjustmentId',a->>'adjustmentId','reason','정상 감점 복구'));
 assert (select score=100 and manual_score=0 from public.gr_school_scores where school_id='B000002124' and week='2000-01-03');
 -- Current-week successful game submissions must add to the play component,
 -- and undoing a manual adjustment must preserve those later earned points.
 insert into public.gr_players(token_hash,ip_hash) values(pid,'ledger-regression');
 insert into public.gr_runs(token_hash,school_id,seed,started_at) values(pid,'B000002124',1,now()-interval '1 second') returning id into rid;
 d:=public.gr_admin_scores(sess,'view',jsonb_build_object('schoolId','B000002124','week',date_trunc('week',now() at time zone 'Asia/Seoul')::date));
 a:=public.gr_admin_scores(sess,'apply',jsonb_build_object('schoolId','B000002124','week',date_trunc('week',now() at time zone 'Asia/Seoul')::date,'amount',500,'reason','이후 경기 보존 검증','requestId',gen_random_uuid()));
 perform public.gr_commit(rid,pid,70,4);
 perform public.gr_admin_scores(sess,'revert',jsonb_build_object('adjustmentId',a->>'adjustmentId','reason','이후 경기 보존 취소'));
 assert (select score=(d->>'score')::bigint+70 and play_score=(d->>'playScore')::bigint+70 and manual_score=(d->>'manualScore')::bigint from public.gr_school_scores where school_id='B000002124' and week=date_trunc('week',now() at time zone 'Asia/Seoul')::date);
 perform public.gr_admin_action(sess,'moderate',jsonb_build_object('runId',rid,'excluded',true,'reason','가점 후 경기 제외'));
 perform public.gr_admin_action(sess,'moderate',jsonb_build_object('runId',rid,'excluded',false,'reason','가점 후 경기 복구'));
 assert (select score=(d->>'score')::bigint+70 and play_score=(d->>'playScore')::bigint+70 from public.gr_school_scores where school_id='B000002124' and week=date_trunc('week',now() at time zone 'Asia/Seoul')::date);
end $test$;
rollback;
