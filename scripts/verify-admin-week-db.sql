-- Synthetic week fixtures, never retained in public rankings.
begin;
do $test$
declare actor uuid;sess text:=encode(extensions.gen_random_bytes(32),'hex');pid text:=encode(extensions.gen_random_bytes(32),'hex');d jsonb;x jsonb;w date:='2000-01-03';blocked boolean:=false;
begin
 insert into public.gr_admin_accounts(username,password_hash) values('week_'||substr(replace(gen_random_uuid()::text,'-',''),1,12),'unused-week-test') returning id into actor;
 insert into public.gr_admin_sessions(token_hash,admin_id) values(sess,actor);
 assert not has_function_privilege('anon','public.gr_admin_week(text,date,text,text,text,text,integer)','execute');
 begin perform public.gr_admin_week(repeat('0',64),w);exception when sqlstate '28000' then blocked:=true;end;assert blocked;
 insert into public.gr_players(token_hash,ip_hash) values(pid,'week-regression');
 insert into public.gr_school_scores(school_id,week,score,play_score,manual_score,hits,runs) values('B000002124',w,300,100,200,10,1),('B000009633',w,300,300,0,20,1);
 -- One player across two schools is counted once, and boundaries use KST.
 insert into public.gr_runs(token_hash,school_id,seed,started_at,submitted_at,score,hits) values
 (pid,'B000002124',1,'2000-01-02T15:00:00Z','2000-01-02T15:01:00Z',100,10),
 (pid,'B000009633',2,'2000-01-09T14:59:59Z',null,0,0),
 (pid,'B000002124',3,'2000-01-02T14:59:59Z',null,0,0),
 (pid,'B000002124',4,'2000-01-09T15:00:00Z',null,0,0);
 insert into public.gr_runs(token_hash,school_id,seed,started_at,excluded) values(pid,'B000002124',5,'2000-01-03T00:00:00Z',true);
 d:=public.gr_admin_week(sess,w);assert (d->'summary'->>'players')::int=1;assert (d->'summary'->>'starts')::int=2;assert (d->'summary'->>'completed')::int=1;assert (d->'summary'->>'score')::int=600;assert (d->>'total')::int=2;assert jsonb_array_length(d->'schools')=2;
 assert (select count(*)=2 from jsonb_array_elements(d->'champions') c where c->>'kind'='national-all');
 assert not d::text like '%token_hash%';assert not d::text like '%'||pid||'%';
 d:=public.gr_admin_week(sess,w,'서울가락');assert (d->>'total')::int=1;assert d->'schools'->0->>'id'='B000002124';assert (d->'schools'->0->>'score')::int=300;assert (d->'schools'->0->>'players')::int=1;
 d:=public.gr_admin_week(sess,w,'없는학교테스트');assert (d->>'total')::int=0;
 -- Search can find official zero-score schools without populating the default list.
 d:=public.gr_admin_week(sess,w-7,'서울가락');assert (d->>'total')::int=1;assert (d->'schools'->0->>'score')::int=0;assert d->'schools'->0->>'place' is null;
 d:=public.gr_admin_week(sess,w,'','','','',1);assert jsonb_array_length(d->'schools')=0;assert (d->>'total')::int=2;
 perform public.gr_close_week(w);d:=public.gr_admin_week(sess,w);assert d->>'closedAt' is not null;assert (select count(*)=2 from jsonb_array_elements(d->'champions') c where c->>'kind'='national-all');
 x:=public.gr_admin_scores(sess,'apply',jsonb_build_object('schoolId','B000002124','week',w,'amount',100,'reason','주간 화면 연동 검증','requestId',gen_random_uuid()));
 d:=public.gr_admin_week(sess,w);assert (d->'schools'->0->>'score')::int=400;assert (select count(*)=1 from jsonb_array_elements(d->'champions') c where c->>'kind'='national-all');assert (d->'summary'->>'players')::int=1;assert (d->'summary'->>'starts')::int=2;
 d:=public.gr_admin_analytics_week(sess,w);assert (d->'summary'->>'starts')::int=2;assert (d->'summary'->>'completed')::int=1;assert (d->'summary'->>'players')::int=1;assert (d->'summary'->>'score')::int=100;assert jsonb_array_length(d->'daily')=7;assert (d->>'fromAt')::timestamptz='2000-01-02T15:00:00Z'::timestamptz;assert (d->>'toAt')::timestamptz='2000-01-09T15:00:00Z'::timestamptz;
 assert not has_function_privilege('anon','public.gr_admin_analytics_week(text,date,text,text,text)','execute');
 d:=public.gr_league_week(w,'national','','','','B000002124',0,'');assert d->>'week'=w::text;assert (d->'mine'->>'score')::int=400;assert (d->'podium'->0->>'score')::int=400;
 d:=public.gr_league_week(w,'local','서울특별시','송파구','초등학교','B000002124',0,'');assert (d->'mine'->>'rank')::int=1;
 d:=public.gr_league_week(w-7,'national','','','','B000002124',0,'서울가락');assert (d->'mine'->>'score')::int=0;assert d->'mine'->>'rank' is null;
 blocked:=false;begin perform public.gr_admin_week(sess,w+1);exception when others then blocked:=true;end;assert blocked;
end $test$;
rollback;
