-- Run against a GR CLICK database as its owner. Every fixture is rolled back.
begin;
do $test$
declare sess text:=repeat('c',64);actor uuid;d jsonb;r public.gr_runs;before_score bigint;w date;blocked boolean:=false;test_name text:='test_'||substr(replace(gen_random_uuid()::text,'-',''),1,12);
begin
 insert into public.gr_admin_accounts(username,password_hash) values(test_name,extensions.crypt(repeat('a',64),extensions.gen_salt('bf',12))) returning id into actor;
 assert not has_table_privilege('anon','public.gr_admin_accounts','select');
 assert not has_table_privilege('authenticated','public.gr_admin_sessions','select');
 assert not has_function_privilege('anon','public.gr_admin_action(text,text,jsonb)','execute');
 begin perform public.gr_admin_actor(repeat('0',64));exception when sqlstate '28000' then blocked:=true;end;assert blocked;
 d:=public.gr_admin_login(test_name,repeat('0',64),'regression-ip',sess);assert d ? 'error';
 d:=public.gr_admin_login(test_name,repeat('a',64),'regression-ip',sess);assert d->>'username'=test_name;
 d:=public.gr_admin_action(sess,'dashboard');assert d ? 'stats';
 perform public.gr_admin_action(sess,'settings','{"maintenance":true,"message":"회귀 검증 점검"}');assert (select maintenance from public.gr_ops_settings where id);
 perform public.gr_admin_action(sess,'logo','{"schoolId":"B000002124","path":"B000002124/abc.webp"}');assert (select logo_path='B000002124/abc.webp' from public.gr_school_identity where school_id='B000002124');
 select * into r from public.gr_runs where submitted_at is not null and score>0 and not excluded order by started_at desc limit 1;
 if r.id is not null then
  w:=date_trunc('week',r.started_at at time zone 'Asia/Seoul')::date;
  select score into before_score from public.gr_school_scores where school_id=r.school_id and week=w;
  perform public.gr_admin_action(sess,'moderate',jsonb_build_object('runId',r.id,'excluded',true,'reason','회귀 검증 제외'));
  assert (select score=greatest(0,before_score-r.score) from public.gr_school_scores where school_id=r.school_id and week=w);
  perform public.gr_admin_action(sess,'moderate',jsonb_build_object('runId',r.id,'excluded',false,'reason','회귀 검증 복구'));
  assert (select score=before_score from public.gr_school_scores where school_id=r.school_id and week=w);
 end if;
 insert into public.gr_school_scores(school_id,week,score,hits,runs) select id,'2000-01-03',777,1,1 from public.gr_schools order by id limit 2;
 perform public.gr_close_week('2000-01-03');assert (select count(*)=2 from public.gr_awards where week='2000-01-03' and kind='national-all' and active);
 d:=public.gr_close_week('2000-01-03');assert (d->>'alreadyClosed')::boolean;
 perform public.gr_admin_action(sess,'logout');blocked:=false;
 begin perform public.gr_admin_actor(sess);exception when sqlstate '28000' then blocked:=true;end;assert blocked;
end $test$;
rollback;
