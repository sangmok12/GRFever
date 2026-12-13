-- Preserve in-flight v3 rounds while binding new rounds to their actual engine.
alter table public.gr_runs add column engine_version text not null default '2026-12-clock-v3';
create function public.gr_begin_versioned(p_token text,p_ip text,p_school text,p_seed bigint,p_version text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;begin
 if p_version<>'2026-12-fever-exit-v4' then raise exception '게임을 새로고침해주세요';end if;
 result:=public.gr_begin(p_token,p_ip,p_school,p_seed);
 update public.gr_runs set engine_version=p_version where id=(result->>'id')::uuid;
 return result;
end$$;
revoke all on function public.gr_begin_versioned(text,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.gr_begin_versioned(text,text,text,bigint,text) to service_role;
