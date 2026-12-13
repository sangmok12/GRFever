import {createPortal} from 'react-dom';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {Rankings} from './api';
import {GameWord} from './GameArt';
import {shortSchoolName} from './social';
import {rankWindow,playRankReveal} from './rank-reveal';
import './rank-reveal.css';
export const REVEAL_MS=3200;
export function RankReveal({data,error,onRetry,audio,sound}:{data:Rankings|null;error:string;onRetry:()=>void;audio:AudioContext|null;sound:boolean}){
 const [settled,SetSettled]=useState(false),[replay,Replay]=useState(0);
 const reduced=useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 const card=useRef<HTMLDivElement>(null),reel=useRef<HTMLDivElement>(null);
 const group=data?.groups.find(g=>g.id==='local-level');
 const rows=useMemo(()=>data&&group?rankWindow(group,data.school.id):[],[data,group]);
 useEffect(()=>{if(!data)return;SetSettled(false);const timer=setTimeout(()=>SetSettled(true),REVEAL_MS);return()=>clearTimeout(timer)},[data,replay]);
 useEffect(()=>{if(settled||!data||!reel.current||reduced.current)return;const track=reel.current;
  // Use measured pixels: older mobile browsers cannot multiply CSS variables in calc().
  const distance=track.scrollHeight/6*5;
  const animation=track.animate([{transform:'translateY(0)'},{transform:`translateY(-${distance}px)`}],{duration:REVEAL_MS-100,easing:'cubic-bezier(.2,.55,.25,1)',fill:'forwards'});
  return()=>animation.cancel();
 },[data,rows,settled,replay]);
 useEffect(()=>{if(!data||!audio||!sound||settled||document.hidden||reduced.current)return;void audio.resume();return playRankReveal(audio)},[data,audio,sound,settled,replay]);
 useEffect(()=>{if(!data||settled)return;const previous=document.activeElement as HTMLElement|null;card.current?.querySelector<HTMLButtonElement>('button')?.focus();const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();SetSettled(true)}if(e.key==='Tab'){e.preventDefault();card.current?.querySelector<HTMLButtonElement>('button')?.focus()}};window.addEventListener('keydown',onKey);return()=>{window.removeEventListener('keydown',onKey);if(previous?.isConnected)previous.focus()}},[data,settled]);
 if(!data||!group)return <section className="rank-reveal rank-wait" aria-label="학교 순위 확인"><span>우리 동네 순위</span>{error?<><p>순위를 불러오지 못했어요</p><button onClick={onRetry}>순위 다시 확인</button></>:<><div className="rank-scan" aria-hidden="true"><i/><i/><i/></div><p>점수 반영 후 순위 확인 중…</p></>}</section>;
 const level=data.school.level.replace('등학교','').replace('학교','');
 const content=<section className={'rank-reveal '+(settled?'landed':'rolling rank-spotlight')} aria-label="우리 동네 같은 학교급 순위" role={settled?undefined:'dialog'} aria-modal={!settled||undefined}>
  <div className="rank-reveal-card" ref={card}>
   <div className="reveal-heading"><span>{data.school.district} · {level}</span><b>{settled?'우리 학교 순위':'우리 학교는 몇 위?!'}</b></div>
   {!settled&&<div className="rank-showtime"><GameWord text="RANK" tone="gold"/><span>바바바바…</span></div>}
   <div className="rank-jackpot" aria-live="polite">{settled?<GameWord text={group.rank?`${group.rank}위!`:'첫 도전!'} tone="gold"/>:<div className="rank-digits" aria-hidden="true"><span>7<br/>3<br/>9<br/>2<br/>5<br/>1<br/>8<br/>4<br/>6</span><b>위</b></div>}</div>
   <div className="rank-slot" style={{'--row-count':Math.max(1,rows.length)} as import('react').CSSProperties}>
    {!settled?<div className="rank-reel" ref={reel} aria-hidden="true">{Array.from({length:6},(_,cycle)=><div className="rank-cycle" key={cycle}>{rows.map(s=><div className="rank-row" key={s.id}><b>{s.rank??'—'}</b><span>{shortSchoolName(s.name)}</span><strong>{s.score.toLocaleString()}<small>점</small></strong></div>)}<div className="rank-row reel-divider">◆ ◆ ◆</div></div>)}</div>:<ol aria-label="앞뒤 학교 순위">{rows.map(s=><li className={'rank-row '+(s.id===data.school.id?'our-rank':'')} key={s.id}><b>{s.rank??'—'}</b><span>{shortSchoolName(s.name)}{s.id===data.school.id&&<small>우리 학교</small>}</span><strong>{s.score.toLocaleString()}<small>점</small></strong></li>)}</ol>}
   </div>
   {settled?<><p className="rank-chase">{!group.rank?'첫 점수를 만들어보자!':rows.length===1?'동네 첫 주자! 이 자리를 지켜라':group.gap>0?`바로 위 학교까지 +${(group.gap+1).toLocaleString()}점`:'우리 동네 1등! 왕좌를 지켜라'}</p><button className="rank-replay" onClick={()=>{reduced.current=false;Replay(n=>n+1)}}>↻ 순위 다시 보기</button></>:<button className="rank-skip" onClick={()=>SetSettled(true)}>결과 바로 보기</button>}
   {settled&&<div className="reveal-sparks" aria-hidden="true">{Array.from({length:8},(_,i)=><i key={i} style={{'--spark':i} as import('react').CSSProperties}/>)}</div>}
  </div>
 </section>;
 return settled?content:createPortal(content,document.body);
}
