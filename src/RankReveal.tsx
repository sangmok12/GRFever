import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Rankings} from './api';
import {GameWord} from './GameArt';
import {shortSchoolName} from './social';
import {rankWindow,playRankReveal,RANK_MOTION_MS} from './rank-reveal';
import './rank-reveal.css';

export function RankReveal({data,error,onRetry,audio,sound}:{data:Rankings|null;error:string;onRetry:()=>void;audio:AudioContext|null;sound:boolean}){
 const [landed,SetLanded]=useState(false),[replay,Replay]=useState(0);
 const list=useRef<HTMLOListElement>(null),moving=useRef(false);
 const played=useRef<{data:Rankings;replay:number}|null>(null);
 const group=data?.groups.find(g=>g.id==='local-level');
 const rows=useMemo(()=>data&&group?rankWindow(group,data.school.id):[],[data,group]);
 // One real list stays mounted throughout. Only compositor transforms move;
 // no fabricated ranks, repeated schools, per-frame React renders, or reparenting.
 useLayoutEffect(()=>{
  if(!data||!list.current)return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){moving.current=false;SetLanded(true);return}
  moving.current=true;
  SetLanded(false);
  const track=list.current,animations:Animation[]=[];
  const distance=Math.min(150,Math.max(68,track.getBoundingClientRect().height*.7));
  const motion=track.animate([
   {transform:`translate3d(0,${distance}px,0)`,opacity:0,offset:0,easing:'cubic-bezier(.18,.65,.25,1)'},
   {transform:'translate3d(0,-7px,0)',opacity:1,offset:.78,easing:'cubic-bezier(.3,0,.2,1)'},
   {transform:'translate3d(0,0,0)',opacity:1,offset:1}
  ],{duration:RANK_MOTION_MS,fill:'both'});
  animations.push(motion);
  Array.from(track.children).forEach((row,i)=>animations.push(row.animate([
   {transform:`translate3d(${i%2?-22:22}px,0,0)`,opacity:0},
   {transform:'translate3d(0,0,0)',opacity:1}
  ],{duration:560,delay:100+i*65,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'})));
  let active=true;
  void motion.finished.then(()=>{if(active){moving.current=false;SetLanded(true)}}).catch(()=>{});
  return()=>{active=false;moving.current=false;animations.forEach(animation=>animation.cancel())};
 },[data,rows,replay]);
 // Independent of the landing state so the chord's tail isn't cut off.
 useEffect(()=>{
  if(!data||!audio||!sound||!moving.current||document.hidden)return;
  if(played.current?.data===data&&played.current.replay===replay)return;
  played.current={data,replay};
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduced)return;
  void audio.resume().catch(()=>{});
  return playRankReveal(audio);
 },[data,audio,sound,replay]);

 if(!data||!group||!rows.some(s=>s.id===data.school.id))return <section className="rank-reveal rank-wait" aria-label="학교 순위 확인">
  <div className="rank-eyebrow">우리 동네 · 학교 순위</div>
  {error||data?<><p>순위를 불러오지 못했어요</p><button onClick={onRetry}>순위 다시 확인</button></>:<><div className="rank-skeleton" aria-hidden="true"><i/><i/><i/></div><p role="status">점수 반영 후 순위 확인 중…</p></>}
 </section>;
 const me=rows.find(s=>s.id===data.school.id);
 const ahead=me?rows.some(s=>s.score>me.score):false;
 const chase=!group.rank?'첫 점수를 만들어보자!':rows.length===1?'우리 동네 첫 주자':group.gap>0&&ahead?`다음 학교 추월까지 +${(group.gap+1).toLocaleString()}점`:group.rank===1?'우리 동네 1위!':'우리 학교의 다음 도전을 기다려!';
 return <section className={`rank-reveal ${landed?'is-landed':'is-arriving'}${rows.length===1?' single-school':''}`} aria-label="우리 동네 같은 학교급 순위">
  <div className="rank-heading">
   <div><span className="rank-eyebrow">{data.school.district} · {data.school.level}</span><GameWord text="우리 학교" tone="ice"/></div>
   <div className="rank-standing" aria-live="polite" aria-label={landed?(group.rank?`우리 학교 ${group.rank}위`:'아직 순위 없음'):undefined}>
    <GameWord text={group.rank?`${group.rank}위`:'첫 도전'} tone="gold"/>
   </div>
  </div>
  <div className="rank-viewport">
   <div className="rank-lanes" aria-hidden="true"><i/><i/><i/></div>
   <ol className="rank-list-track" ref={list} aria-label="앞뒤 학교 순위">
    {rows.map(s=><li className={`rank-row${s.id===data.school.id?' our-rank':''}`} key={s.id} aria-current={s.id===data.school.id?'true':undefined}>
     <b className="rank-position">{s.rank??'—'}<small>위</small></b>
     <span className="rank-school" title={s.name}><span className="rank-school-name">{shortSchoolName(s.name)}</span>{s.id===data.school.id&&<small>우리 학교</small>}</span>
     <strong>{s.score.toLocaleString()}<small>점</small></strong>
     {s.id===data.school.id&&<span className="rank-sheen" aria-hidden="true"/>}
    </li>)}
   </ol>
  </div>
  <div className="rank-footer">
   <p className="rank-chase" aria-live="polite">{landed?chase:'\u00a0'}</p>
   <button className="rank-replay" aria-label="순위 다시 보기" onClick={()=>Replay(n=>n+1)} disabled={!landed}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9a8 8 0 1 1 0 6M4 3v6h6"/></svg>다시 보기</button>
  </div>
 </section>;
}
