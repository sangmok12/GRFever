-- Owner-only regression fixtures; no real record is retained or modified.
begin;
do $test$
declare actor uuid;sess text:=encode(extensions.gen_random_bytes(32),'hex');u text:=encode(extensions.gen_random_bytes(32),'hex');v text:=encode(extensions.gen_random_bytes(32),'hex');before jsonb;after jsonb;filtered_before jsonb;filtered_after jsonb;d date:=(now() at time zone 'Asia/Seoul')::date;first_at timestamptz;second_at timestamptz;blocked boolean:=false;
begin
 insert into public.gr_admin_accounts(username,password_hash) values('test_'||substr(replace(gen_random_uuid()::text,'-',''),1,12),'unused-for-aggregate-test') returning id into actor;
 insert into public.gr_admin_sessions(token_hash,admin_id) values(sess,actor);
 assert not has_function_privilege('anon','public.gr_admin_analytics(text,integer,text,text,text)','execute');
 begin perform public.gr_admin_analytics(repeat('0',64));exception when sqlstate '28000' then blocked:=true;end;assert blocked;
 before:=public.gr_admin_analytics(sess,7);
 filtered_before:=public.gr_admin_analytics(sess,7,'서울특별시','송파구','초등학교');
 first_at:=((d-2)::timestamp at time zone 'Asia/Seoul')+interval '23 hours 59 minutes';second_at:=((d-1)::timestamp at time zone 'Asia/Seoul');
 insert into public.gr_players(token_hash,ip_hash,created_at) values(u,'analytics-regression',now()-interval '100 days'),(v,'analytics-regression',now()-interval '3 days');
 insert into public.gr_runs(token_hash,school_id,seed,started_at,submitted_at,score,hits,closed,excluded) values
 (u,'B000002124',1,first_at,first_at+interval '1 minute',100,10,true,false),
 (u,'B000002124',1,second_at,second_at+interval '1 minute',200,20,true,false),
 (u,'B000009633',1,second_at+interval '1 hour',null,0,0,true,false),
 (v,'B000009633',1,second_at+interval '2 hours',second_at+interval '2 hours 1 minute',300,30,true,false),
 (v,'B000009633',1,second_at+interval '3 hours',second_at+interval '3 hours 1 minute',9999,999,true,true);
 after:=public.gr_admin_analytics(sess,7);
 assert (after#>>'{summary,players}')::bigint=(before#>>'{summary,players}')::bigint+2;
 assert (after#>>'{summary,newPlayers}')::bigint=(before#>>'{summary,newPlayers}')::bigint+1;
 assert (after#>>'{summary,returningPlayers}')::bigint=(before#>>'{summary,returningPlayers}')::bigint+1;
 assert (after#>>'{summary,repeatPlayers}')::bigint=(before#>>'{summary,repeatPlayers}')::bigint+1;
 assert (after#>>'{summary,starts}')::bigint=(before#>>'{summary,starts}')::bigint+4;
 assert (after#>>'{summary,completed}')::bigint=(before#>>'{summary,completed}')::bigint+3;
 assert (after#>>'{summary,score}')::bigint=(before#>>'{summary,score}')::bigint+600;
 assert (after#>>'{summary,hits}')::bigint=(before#>>'{summary,hits}')::bigint+60;
 assert jsonb_array_length(after->'daily')=7;
 assert ((select x->>'starts' from jsonb_array_elements(after->'daily')x where x->>'day'=(d-2)::text)::bigint)=((select x->>'starts' from jsonb_array_elements(before->'daily')x where x->>'day'=(d-2)::text)::bigint)+1,'KST day boundary lost';
 filtered_after:=public.gr_admin_analytics(sess,7,'서울특별시','송파구','초등학교');
 assert (filtered_after#>>'{summary,players}')::bigint=(filtered_before#>>'{summary,players}')::bigint+1;
 assert (filtered_after#>>'{summary,starts}')::bigint=(filtered_before#>>'{summary,starts}')::bigint+2;
 after:=public.gr_admin_analytics(sess,7,'없는 지역','','');assert (after#>>'{summary,players}')::integer=0;assert jsonb_array_length(after->'daily')=7;assert jsonb_array_length(after->'regions')=0;
 assert not (after::text like '%token_hash%');assert not (after::text like '%ip_hash%');
 blocked:=false;begin perform public.gr_admin_analytics(sess,365);exception when others then blocked:=true;end;assert blocked;
end $test$;
rollback;
