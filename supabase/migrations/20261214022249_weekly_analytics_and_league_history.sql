-- Weekly KST analytics and historical public league. Existing endpoints remain compatible.
create function public.gr_admin_analytics_week(p_session text,p_week date,p_province text default '',p_district text default '',p_level text default '') returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare actor uuid:=public.gr_admin_actor(p_session);from_at timestamptz;to_at timestamptz;result jsonb;
begin
 if p_week is null or extract(isodow from p_week)<>1 or p_week>date_trunc('week',now() at time zone 'Asia/Seoul')::date or p_province is null or length(p_province)>40 or p_district is null or length(p_district)>40 or p_level is null or p_level not in('','초등학교','중학교','고등학교') or (p_district<>'' and p_province='') then raise exception '집계 필터를 확인해주세요';end if;
 from_at:=p_week::timestamp at time zone 'Asia/Seoul';to_at:=(p_week+7)::timestamp at time zone 'Asia/Seoul';
 with base as materialized(
  select r.token_hash,r.school_id,r.started_at,(r.started_at at time zone 'Asia/Seoul')::date as activity_day,r.submitted_at is not null as completed,
  case when r.submitted_at is not null then r.score else 0 end score,case when r.submitted_at is not null then r.hits else 0 end hits,
  s.name,s.province,s.district,s.level,p.created_at as first_play
  from public.gr_runs r join public.gr_players p on p.token_hash=r.token_hash join public.gr_schools s on s.id=r.school_id
  where not r.excluded and r.started_at>=from_at and r.started_at<to_at and r.started_at<=now() and (p_province='' or s.province=p_province) and (p_district='' or s.district=p_district) and (p_level='' or s.level=p_level)
 ),players as(select token_hash,min(first_play) first_play,count(*) plays from base group by token_hash),
 totals as(select count(*) starts,count(*) filter(where completed) completed,count(distinct school_id) schools,coalesce(sum(score),0) score,coalesce(sum(hits),0) hits from base),
 day_stats as(select activity_day,count(distinct token_hash) players,count(*) starts,count(*) filter(where completed) completed from base group by activity_day),
 days as(select p_week+i as activity_day from generate_series(0,6)i),
 regions as(select province,district,count(distinct token_hash) players,count(*) starts,count(*) filter(where completed) completed,count(distinct school_id) schools,coalesce(sum(hits),0) hits,coalesce(sum(score),0) score from base group by province,district),
 school_stats as(select school_id,name,province,district,level,count(distinct token_hash) players,count(*) starts,count(*) filter(where completed) completed,coalesce(sum(hits),0) hits,coalesce(sum(score),0) score from base group by school_id,name,province,district,level)
 select jsonb_build_object('week',p_week,'days',7,'fromAt',from_at,'toAt',to_at,'asOf',now(),'timeZone','Asia/Seoul',
 'summary',jsonb_build_object('players',(select count(*) from players),'newPlayers',(select count(*) from players where first_play>=from_at),'returningPlayers',(select count(*) from players where first_play<from_at),'repeatPlayers',(select count(*) from players where plays>=2),
 'starts',t.starts,'completed',t.completed,'schools',t.schools,'hits',t.hits,'score',t.score,
 'completionRate',coalesce(round(t.completed*100.0/nullif(t.starts,0),1),0),'replayRate',coalesce(round((select count(*) from players where plays>=2)*100.0/nullif((select count(*) from players),0),1),0),'playsPerPlayer',coalesce(round(t.starts::numeric/nullif((select count(*) from players),0),2),0)),
 'daily',(select jsonb_agg(jsonb_build_object('day',d.activity_day,'players',coalesce(s.players,0),'starts',coalesce(s.starts,0),'completed',coalesce(s.completed,0)) order by d.activity_day) from days d left join day_stats s on s.activity_day=d.activity_day),
 'regionCount',(select count(*) from regions),
 'regions',coalesce((select jsonb_agg(to_jsonb(x) order by x.players desc,x.starts desc,x.province,x.district) from(select * from regions order by players desc,starts desc,province,district limit 50)x),'[]'::jsonb),
 'schools',coalesce((select jsonb_agg(jsonb_build_object('schoolId',x.school_id,'name',x.name,'province',x.province,'district',x.district,'level',x.level,'players',x.players,'starts',x.starts,'completed',x.completed,'hits',x.hits,'score',x.score) order by x.players desc,x.starts desc,x.name,x.school_id) from(select * from school_stats order by players desc,starts desc,name,school_id limit 50)x),'[]'::jsonb)) into result from totals t;
 return result;
end$$;
revoke all on function public.gr_admin_analytics_week(text,date,text,text,text) from public,anon,authenticated;
grant execute on function public.gr_admin_analytics_week(text,date,text,text,text) to service_role;

create function public.gr_league_week(p_week date,p_scope text default 'national',p_province text default '',p_district text default '',p_level text default '',p_school text default null,p_page integer default 0,p_q text default '') returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare w date:=p_week;result jsonb;begin
 if p_week is null or extract(isodow from p_week)<>1 or p_week>date_trunc('week',now() at time zone 'Asia/Seoul')::date or p_scope not in ('national','local') or p_level not in ('','초등학교','중학교','고등학교') or length(p_q)>40 then raise exception '리그 필터 오류';end if;
 with pool as materialized(select s.id,s.name,s.province,s.district,s.level,coalesce(c.score,0) score,coalesce(c.hits,0) hits,coalesce(c.runs,0) runs from public.gr_schools s left join public.gr_school_scores c on c.school_id=s.id and c.week=w where (p_scope='national' or (s.province=p_province and s.district=p_district)) and (p_level='' or s.level=p_level)),
 ranked as materialized(select *,case when score>0 then rank() over(order by score desc) end rank,case when score>0 then count(*) over(partition by score) else 0 end tied from pool),
 filtered as(select * from ranked where p_q='' or position(lower(p_q) in lower(name))>0),
 page_rows as(select * from filtered order by score desc,name,id limit 20 offset greatest(0,least(p_page,1000))*20),
 podium_rows as(select * from ranked where score>0 order by score desc,name,id limit 3),
 mine as(select * from ranked where id=p_school),
 chase as(select * from ranked where score>(select score from mine) order by score,name,id limit 1),
 click_leader as(select * from ranked where hits>0 order by hits desc,score desc,name,id limit 1)
 select jsonb_build_object('week',w,'total',(select count(*) from pool),'participating',(select count(*) from pool where score>0),'totalScore',coalesce((select sum(score) from pool),0),'totalHits',coalesce((select sum(hits) from pool),0),'filteredTotal',(select count(*) from filtered),'page',greatest(0,least(p_page,1000)),'rows',coalesce((select jsonb_agg(to_jsonb(t)) from page_rows t),'[]'::jsonb),'podium',coalesce((select jsonb_agg(to_jsonb(t)) from podium_rows t),'[]'::jsonb),'mine',(select to_jsonb(t) from mine t),'chase',(select to_jsonb(t) from chase t),'clickLeader',(select to_jsonb(t) from click_leader t)) into result;
 return result;
end$$;
revoke all on function public.gr_league_week(date,text,text,text,text,text,integer,text) from public;
grant execute on function public.gr_league_week(date,text,text,text,text,text,integer,text) to anon,authenticated,service_role;
