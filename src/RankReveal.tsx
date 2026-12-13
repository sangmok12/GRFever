import {useEffect,useMemo,useState} from 'react';
import type {Rankings} from './api';
import {GameWord} from './GameArt';
import {shortSchoolName} from './social';
import {rankWindow,playRankReveal} from './rank-reveal';
import './rank-reveal.css';
export function RankReveal({data,error,onRetry,audio,sound}:{data:Rankings|null;error:string;onRetry:()=>void;audio:AudioContext|null;sound:boolean}){
 const [settled,SetSettled]=useState(false);
 const group=data?.groups.find(g=>g.id==='local-level');
 const rows=useMemo(()=>data&&group?rankWindow(group,data.school.id):[],[data,group]);
 useEffect(()=>{if(!data)return;const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;SetSettled(reduced);const timer=setTimeout(()=>SetSettled(true),2000);return()=>clearTimeout(timer)},[data]);
 useEffect(()=>{if(!data||!audio||!sound||document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;void audio.resume();return playRankReveal(audio)},[data,audio,sound]);
 if(!data||!group)return <section className="rank-reveal rank-wait" aria-label="학교 순위 확인"><span>우리 동네 순위</span>{error?<><p>순위를 불러오지 못했어요</p><button onClick={onRetry}>순위 다시 확인</button></>:<><div className="rank-scan" aria-hidden="true"><i/><i/><i/></div><p>점수 반영 후 순위 확인 중…</p></>}</section>;
 const level=data.school.level.replace('등학교','').replace('학교','');
 const reelRows=Array.from({length:6},()=>rows).flat();
 return <section className={'rank-reveal '+(settled?'landed':'rolling')} aria-label="우리 동네 같은 학교급 순위">
  <div className="reveal-heading"><span>{data.school.district} · {level}</span><b>{settled?'우리 학교 순위':'두구두구…'}</b></div>
  <div className="rank-jackpot" aria-live="polite">{settled?<GameWord text={group.rank?`${group.rank}위!`:'첫 도전!'} tone="gold"/>:<div className="rank-digits" aria-hidden="true"><span>7<br/>3<br/>9<br/>2<br/>5<br/>1<br/>8<br/>4<br/>6</span></div>}</div>
  <div className="rank-slot" style={{'--row-count':Math.max(1,rows.length)} as import('react').CSSProperties}>
   {!settled?<div className="rank-reel" aria-hidden="true">{reelRows.map((s,i)=><div className="rank-row" key={i}><b>{s.rank??'—'}</b><span>{shortSchoolName(s.name)}</span><strong>{s.score.toLocaleString()}<small>점</small></strong></div>)}</div>:<ol aria-label="앞뒤 학교 순위">{rows.map(s=><li className={'rank-row '+(s.id===data.school.id?'our-rank':'')} key={s.id}><b>{s.rank??'—'}</b><span>{shortSchoolName(s.name)}{s.id===data.school.id&&<small>우리 학교</small>}</span><strong>{s.score.toLocaleString()}<small>점</small></strong></li>)}</ol>}
  </div>
  {settled&&<p className="rank-chase">{!group.rank?'첫 점수를 만들어보자!':rows.length===1?'동네 첫 주자! 이 자리를 지켜라':group.gap>0?`바로 위 학교까지 +${(group.gap+1).toLocaleString()}점`:'우리 동네 1등! 왕좌를 지켜라'}</p>}
  {settled&&<div className="reveal-sparks" aria-hidden="true">{Array.from({length:8},(_,i)=><i key={i} style={{'--spark':i} as import('react').CSSProperties}/>)}</div>}
 </section>;
}
