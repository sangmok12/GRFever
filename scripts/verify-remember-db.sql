begin;
do $test$
declare actor uuid;name text:='persist_'||substr(replace(gen_random_uuid()::text,'-',''),1,10);pw text:=encode(extensions.gen_random_bytes(32),'hex');sess text:=encode(extensions.gen_random_bytes(32),'hex');normal text:=encode(extensions.gen_random_bytes(32),'hex');ip text:=encode(extensions.gen_random_bytes(32),'hex');r jsonb;blocked boolean:=false;
begin
 insert into public.gr_admin_accounts(username,password_hash) values(name,extensions.crypt(pw,extensions.gen_salt('bf',4))) returning id into actor;
 assert not has_function_privilege('anon','public.gr_admin_login_remember(text,text,text,text,boolean)','execute');
 r:=public.gr_admin_login_remember(name,pw,ip,normal,false);assert not(r?'error');assert not (r->>'remember')::boolean;assert (select expires_at between now()+interval '7 hours' and now()+interval '9 hours' from public.gr_admin_sessions where token_hash=normal);
 r:=public.gr_admin_login_remember(name,pw,ip,sess,true);assert not(r?'error');assert (r->>'remember')::boolean;assert r->>'expiresAt' is null;assert (select expires_at='infinity'::timestamptz from public.gr_admin_sessions where token_hash=sess);assert public.gr_admin_actor(sess)=actor;
 update public.gr_admin_sessions set expires_at=now()-interval '1 second' where token_hash=normal;
 begin perform public.gr_admin_actor(normal);exception when sqlstate '28000' then blocked:=true;end;assert blocked;assert public.gr_admin_actor(sess)=actor;
 update public.gr_admin_accounts set active=false where id=actor;blocked:=false;begin perform public.gr_admin_actor(sess);exception when sqlstate '28000' then blocked:=true;end;assert blocked;update public.gr_admin_accounts set active=true where id=actor;
 perform public.gr_admin_action(sess,'logout');assert not exists(select 1 from public.gr_admin_sessions where token_hash=sess);
 r:=public.gr_admin_login_remember(name,repeat('0',64),ip,sess,true);assert r?'error';assert not exists(select 1 from public.gr_admin_sessions where token_hash=sess);
end $test$;
rollback;
