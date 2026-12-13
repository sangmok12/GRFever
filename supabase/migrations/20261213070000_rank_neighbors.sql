-- Nearby ranked schools for the post-game reveal; no score or access-policy changes.
create or replace function public.gr_rankings(p_school text) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare own public.gr_schools;w date:=date_trunc('week',now() at time zone 'Asia/Seoul')::date;g text;groups jsonb:='[]';item jsonb;begin
 select * into own from public.gr_schools where id=p_school;
 if not found then raise exception '학교 정보가 없습니다';end if;
 foreach g in array array['local-level','local-all','national-level','national-all'] loop
 with pool as(select s.id,s.name,s.level,s.province,s.district,coalesce(c.score,0) score,coalesce(c.hits,0) hits from public.gr_schools s left join public.gr_school_scores c on c.school_id=s.id and c.week=w where (g not in ('local-level','local-all') or (s.province=own.province and s.district=own.district)) and (g not in ('local-level','national-level') or s.level=own.level)),
 ranked as(select *,case when score>0 then rank() over(order by score desc) end rank from pool),me as(select * from ranked where id=p_school),toprows as(select * from ranked order by score desc,name,id limit 8),rivals as(select * from ranked where id<>p_school and score>0 order by abs(score-(select score from me)),name,id limit 4),
 ordered as(select *,row_number() over(order by score desc,name,id) as position from ranked where score>0 or id=p_school),
 nearby as(select * from ordered where position>=greatest(1,least((select position from ordered where id=p_school)-2,(select count(*) from ordered)-4)) order by position limit 5)
 select jsonb_build_object('id',g,'rank',(select rank from me),'total',(select count(*) from pool),'score',(select score from me),'gap',coalesce((select min(score) from pool where score>(select score from me))-(select score from me),0),'participating',(select count(*) from pool where score>0),'neighbors',coalesce((select jsonb_agg(to_jsonb(t) order by t.position) from nearby t),'[]'::jsonb),'leaderboard',coalesce((select jsonb_agg(to_jsonb(t)) from toprows t),'[]'::jsonb),'rivals',coalesce((select jsonb_agg(to_jsonb(t)) from rivals t),'[]'::jsonb)) into item;
 groups:=groups||jsonb_build_array(item);
 end loop;
 return jsonb_build_object('school',to_jsonb(own),'week',w,'groups',groups);
end$$;
