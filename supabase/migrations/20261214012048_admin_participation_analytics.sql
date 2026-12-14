-- Private aggregate analytics, using existing anonymous game records only.
create index gr_runs_analytics_period on public.gr_runs(started_at desc,school_id) where not excluded;
create function public.gr_admin_analytics(p_session text,p_days integer default 7,p_province text default '',p_district text default '',p_level text default '') returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare actor uuid:=public.gr_admin_actor(p_session);today date:=(now() at time zone 'Asia/Seoul')::date;from_at timestamptz;result jsonb;
begin
 if p_days is null or p_days not in(1,7,30,90) or p_province is null or length(p_province)>40 or p_district is null or length(p_district)>40 or p_level is null or p_level not in('','초등학교','중학교','고등학교') or (p_district<>'' and p_province='') then raise exception '집계 필터를 확인해주세요';end if;
 from_at:=((today-(p_days-1))::timestamp at time zone 'Asia/Seoul');
 with base as materialized(
  select r.token_hash,r.school_id,r.started_at,(r.started_at at time zone 'Asia/Seoul')::date as activity_day,r.submitted_at is not null as completed,
  case when r.submitted_at is not null then r.score else 0 end score,case when r.submitted_at is not null then r.hits else 0 end hits,
  s.name,s.province,s.district,s.level,p.created_at as first_play
  from public.gr_runs r join public.gr_players p on p.token_hash=r.token_hash join public.gr_schools s on s.id=r.school_id
  where not r.excluded and r.started_at>=from_at and r.started_at<=now() and (p_province='' or s.province=p_province) and (p_district='' or s.district=p_district) and (p_level='' or s.level=p_level)
 ),players as(select token_hash,min(first_play) first_play,count(*) plays from base group by token_hash),
 totals as(select count(*) starts,count(*) filter(where completed) completed,count(distinct school_id) schools,coalesce(sum(score),0) score,coalesce(sum(hits),0) hits from base),
 day_stats as(select activity_day,count(distinct token_hash) players,count(*) starts,count(*) filter(where completed) completed from base group by activity_day),
 days as(select today-(p_days-1)+i as activity_day from generate_series(0,p_days-1)i),
 regions as(select province,district,count(distinct token_hash) players,count(*) starts,count(*) filter(where completed) completed,count(distinct school_id) schools,coalesce(sum(hits),0) hits,coalesce(sum(score),0) score from base group by province,district),
 school_stats as(select school_id,name,province,district,level,count(distinct token_hash) players,count(*) starts,count(*) filter(where completed) completed,coalesce(sum(hits),0) hits,coalesce(sum(score),0) score from base group by school_id,name,province,district,level)
 select jsonb_build_object('days',p_days,'fromAt',from_at,'toAt',now(),'timeZone','Asia/Seoul',
 'summary',jsonb_build_object('players',(select count(*) from players),'newPlayers',(select count(*) from players where first_play>=from_at),'returningPlayers',(select count(*) from players where first_play<from_at),'repeatPlayers',(select count(*) from players where plays>=2),
 'starts',t.starts,'completed',t.completed,'schools',t.schools,'hits',t.hits,'score',t.score,
 'completionRate',coalesce(round(t.completed*100.0/nullif(t.starts,0),1),0),'replayRate',coalesce(round((select count(*) from players where plays>=2)*100.0/nullif((select count(*) from players),0),1),0),'playsPerPlayer',coalesce(round(t.starts::numeric/nullif((select count(*) from players),0),2),0)),
 'daily',(select jsonb_agg(jsonb_build_object('day',d.activity_day,'players',coalesce(s.players,0),'starts',coalesce(s.starts,0),'completed',coalesce(s.completed,0)) order by d.activity_day) from days d left join day_stats s on s.activity_day=d.activity_day),
 'regionCount',(select count(*) from regions),
 'regions',coalesce((select jsonb_agg(to_jsonb(x) order by x.players desc,x.starts desc,x.province,x.district) from(select * from regions order by players desc,starts desc,province,district limit 50)x),'[]'::jsonb),
 'schools',coalesce((select jsonb_agg(jsonb_build_object('schoolId',x.school_id,'name',x.name,'province',x.province,'district',x.district,'level',x.level,'players',x.players,'starts',x.starts,'completed',x.completed,'hits',x.hits,'score',x.score) order by x.players desc,x.starts desc,x.name,x.school_id) from(select * from school_stats order by players desc,starts desc,name,school_id limit 50)x),'[]'::jsonb)) into result from totals t;
 return result;
end$$;
revoke all on function public.gr_admin_analytics(text,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.gr_admin_analytics(text,integer,text,text,text) to service_role;
