-- Persistent sessions are created only after password verification, by explicit choice.
create function public.gr_admin_login_remember(p_username text,p_password_hash text,p_ip text,p_session text,p_remember boolean default false) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_remember is null then raise exception '자동 로그인 선택 오류';end if;
 result:=public.gr_admin_login(p_username,p_password_hash,p_ip,p_session);
 if result ? 'error' then return result;end if;
 if p_remember then
  update public.gr_admin_sessions set expires_at='infinity'::timestamptz where token_hash=p_session;
  return result||jsonb_build_object('expiresAt',null,'remember',true);
 end if;
 return result||jsonb_build_object('remember',false);
end$$;
revoke all on function public.gr_admin_login_remember(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.gr_admin_login_remember(text,text,text,text,boolean) to service_role;
