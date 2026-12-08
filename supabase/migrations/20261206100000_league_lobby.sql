create function public.gr_league(p_scope text default 'national',p_province text default '',p_district text default '',p_level text default '',p_school text default null,p_page integer default 0,p_q text default '') returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare w date:=date_trunc('week',now() at time zone 'Asia/Seoul')::date;result jsonb;begin
 if p_scope not in ('national','local') or p_level not in ('','초등학교','중학교','고등학교') or length(p_q)>40 then raise exception '리그 필터 오류';end if;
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
revoke all on function public.gr_league(text,text,text,text,text,integer,text) from public;
grant execute on function public.gr_league(text,text,text,text,text,integer,text) to anon,authenticated,service_role;
create function public.gr_watchlist(p_ids text[]) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from(select s.id,s.name,s.province,s.district,s.level,coalesce(c.score,0) score,coalesce(c.hits,0) hits from public.gr_schools s left join public.gr_school_scores c on c.school_id=s.id and c.week=date_trunc('week',now() at time zone 'Asia/Seoul')::date where s.id=any(p_ids[1:6]) order by coalesce(c.score,0) desc,s.name,s.id)t;
$$;
revoke all on function public.gr_watchlist(text[]) from public;
grant execute on function public.gr_watchlist(text[]) to anon,authenticated,service_role;
