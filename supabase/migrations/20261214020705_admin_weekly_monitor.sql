-- A single week is the unit for monitoring, ranking and score management.
create function public.gr_admin_week(p_session text,p_week date,p_query text default '',p_level text default '',p_province text default '',p_district text default '',p_page integer default 0) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare actor uuid:=public.gr_admin_actor(p_session);from_at timestamptz;to_at timestamptz;result jsonb;
begin
 if p_week is null or extract(isodow from p_week)<>1 or p_week>date_trunc('week',now() at time zone 'Asia/Seoul')::date or p_query is null or length(p_query)>100 or p_level is null or p_level not in('','초등학교','중학교','고등학교') or p_province is null or length(p_province)>40 or p_district is null or length(p_district)>40 or (p_district<>'' and p_province='') or p_page is null or p_page<0 or p_page>1000 then raise exception '주차와 검색 조건을 확인해주세요';end if;
 from_at:=p_week::timestamp at time zone 'Asia/Seoul';to_at:=(p_week+7)::timestamp at time zone 'Asia/Seoul';
 with games as materialized(select r.token_hash,r.school_id,r.submitted_at from public.gr_runs r where r.started_at>=from_at and r.started_at<to_at and not r.excluded),
 activity as(select school_id,count(distinct token_hash) players,count(*) starts,count(*) filter(where submitted_at is not null) completed from games group by school_id),
 ranked as(select c.*,rank() over(order by c.score desc) as place from public.gr_school_scores c where c.week=p_week and c.score>0),
 teams as materialized(select s.id,s.name,s.province,s.district,s.level,i.logo_path,coalesce(c.score,0) score,coalesce(c.play_score,0) play_score,coalesce(c.manual_score,0) manual_score,coalesce(c.hits,0) hits,coalesce(c.runs,0) runs,r.place,coalesce(a.players,0) players,coalesce(a.starts,0) starts,coalesce(a.completed,0) completed,(c.school_id is not null or a.school_id is not null) has_record from public.gr_schools s left join public.gr_school_scores c on c.school_id=s.id and c.week=p_week left join ranked r on r.school_id=s.id left join activity a on a.school_id=s.id left join public.gr_school_identity i on i.school_id=s.id),
 filtered as(select * from teams where (trim(p_query)<>'' or has_record) and (trim(p_query)='' or position(lower(trim(p_query)) in lower(name))>0) and (p_level='' or level=p_level) and (p_province='' or province=p_province) and (p_district='' or district=p_district)),
 leaders as(select t.*,rank() over(partition by level order by score desc) level_place from teams t where score>0),
 winners as(
  select 'national-all'::text kind,''::text category,id,name,score,logo_path from leaders where place=1 and not exists(select 1 from public.gr_week_closures where week=p_week)
  union all select 'national-level',level,id,name,score,logo_path from leaders where level_place=1 and not exists(select 1 from public.gr_week_closures where week=p_week)
  union all select a.kind,a.level,t.id,t.name,a.score,t.logo_path from public.gr_awards a join teams t on t.id=a.school_id where a.week=p_week and a.active and a.kind in('national-all','national-level') and exists(select 1 from public.gr_week_closures where week=p_week)
 ),region_players as(select s.province,s.district,count(distinct g.token_hash) players from games g join public.gr_schools s on s.id=g.school_id group by s.province,s.district),
 regions as(select t.province,t.district,count(*) filter(where t.score>0 or t.starts>0) schools,sum(t.score) score,sum(t.starts) starts,sum(t.completed) completed,coalesce(max(r.players),0) players from teams t left join region_players r on r.province=t.province and r.district=t.district where t.has_record group by t.province,t.district)
 select jsonb_build_object('week',p_week,'fromAt',from_at,'toAt',to_at,'asOf',now(),'closedAt',(select closed_at from public.gr_week_closures where week=p_week),'revision',(select revision from public.gr_week_closures where week=p_week),
 'summary',jsonb_build_object('score',(select coalesce(sum(score),0) from teams),'schools',(select count(*) from teams where score>0 or starts>0),'players',(select count(distinct token_hash) from games),'starts',(select count(*) from games),'completed',(select count(*) from games where submitted_at is not null)),
 'champions',coalesce((select jsonb_agg(to_jsonb(w) order by kind,category,name,id) from winners w),'[]'::jsonb),
 'total',(select count(*) from filtered),'page',p_page,'schools',coalesce((select jsonb_agg(to_jsonb(x) order by score desc,name,id) from(select * from filtered order by score desc,name,id limit 50 offset p_page*50)x),'[]'::jsonb),
 'regions',coalesce((select jsonb_agg(to_jsonb(x) order by players desc,score desc,province,district) from(select * from regions order by players desc,score desc,province,district limit 50)x),'[]'::jsonb)) into result;
 return result;
end$$;
revoke all on function public.gr_admin_week(text,date,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.gr_admin_week(text,date,text,text,text,text,integer) to service_role;
