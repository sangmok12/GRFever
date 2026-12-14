import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {request} from './api';
import './champions.css';
export type Award={week:string;kind:string;province:string;district:string;level:string;school_id:string;name:string;score:number;school_level:string;school_province:string;school_district:string;logo_path:string|null};
type ChampionData={week:string;closed:boolean;champions:Award[];localChampions:Award[];school:{schoolId:string;logoPath:string|null;nationalWins:number;totalWins:number;trophies:Award[]}|null;settings:{maintenance:boolean;message:string}};
const Context=createContext<ChampionData|null>(null);
const BASE='https://fwgawwwkllcqftxbnkaf.supabase.co/storage/v1/object/public/gr-school-logos/';
export function ChampionProvider({schoolId,children}:{schoolId?:string;children:ReactNode}){
 const [data,Data]=useState<ChampionData|null>(null);
 useEffect(()=>{Data(previous=>previous?{...previous,school:null,localChampions:[]}:null);const controller=new AbortController();const load=()=>{if(!document.hidden)request<ChampionData>({action:'champions',schoolId},controller.signal).then(d=>{if(Array.isArray(d.champions)&&Array.isArray(d.localChampions)&&d.settings)Data(d)}).catch(()=>{})};load();const timer=setInterval(load,60000);return()=>{controller.abort();clearInterval(timer)}},[schoolId]);
 return <Context.Provider value={data}>{children}</Context.Provider>;
}
export function Crown({className=''}:{className?:string}){return <svg className={'champ-crown '+className} viewBox="0 0 40 32" aria-hidden="true"><path d="M4 9l8 6L20 3l8 12 8-6-4 19H8Z" fill="#ffda6c" stroke="#805223" strokeWidth="2"/><path d="M10 25h20M20 11v7" fill="none" stroke="#fff3c0" strokeWidth="2"/></svg>}
export function SchoolCrown({schoolId}:{schoolId?:string}){const data=useContext(Context);const national=data?.champions.some(s=>s.school_id===schoolId),local=data?.localChampions.some(s=>s.school_id===schoolId);return national||local?<span className={'school-crown '+(!national?'is-local':'')} role="img" aria-label={national?'지난주 전국 챔피언':'지난주 동네 같은 학교급 챔피언'} title={national?'지난주 전국 챔피언':'지난주 동네 같은 학교급 챔피언'}><Crown/></span>:null}
export function SchoolSeal({schoolId,name,logo}:{schoolId?:string;name:string;logo?:string|null}){
 const data=useContext(Context);const [broken,Broken]=useState(false);
 const mine=data?.school;
 const path=logo??(mine&&mine.schoolId===schoolId?mine.logoPath:null)??[...(data?.champions||[]),...(data?.localChampions||[])].find(s=>s.school_id===schoolId)?.logo_path;
 useEffect(()=>Broken(false),[path]);
 return <span className="school-seal">{path&&!broken?<img src={BASE+path} alt={`${name} 로고`} onError={()=>Broken(true)}/>:<svg viewBox="0 0 64 72" role="img" aria-label={`${name||'학교'} 기본 문장`}><path d="M5 5h54v37c0 12-27 25-27 25S5 54 5 42Z" fill="#293e48" stroke="#cfb66a" strokeWidth="3"/><path d="m32 16 4 9 10 1-8 7 2 10-8-5-8 5 2-10-8-7 10-1Z" fill="#f1d883"/></svg>}</span>
}
export function ChampionHero({onRankings}:{onRankings:(week:string)=>void}){const data=useContext(Context);const [index,Index]=useState(0);const winners=data?.champions||[],winner=winners[index%Math.max(1,winners.length)];
 if(!winner)return data?.settings.maintenance?<div className="maintenance-note" role="status">{data.settings.message}</div>:null;
 return <><section className="champion-hero" aria-label="지난주 전국 챔피언"><div className="champion-label"><Crown/><span>{winners.length>1?'지난주 전국 공동 챔피언':'지난주 전국 챔피언'}</span><small>{winner.week.slice(5).replace('-','.')} 주차</small></div><button className="champion-identity" aria-label="지난주 랭킹 보기" onClick={()=>onRankings(winner.week)}><SchoolSeal schoolId={winner.school_id} name={winner.name} logo={winner.logo_path}/><div><h2>{winner.name}</h2><span>{winner.school_district} · {winner.school_level}</span><strong>{winner.score.toLocaleString()}<small>점</small></strong></div><span className="champion-medal" aria-label="지난주 1위">1<small>CHAMPION</small></span></button>{winners.length>1&&<button className="joint-next" onClick={()=>Index(i=>(i+1)%winners.length)} aria-label="다음 공동 우승 학교">{index%winners.length+1} / {winners.length} →</button>}<span className="champion-shine" aria-hidden="true"/></section>{data?.settings.maintenance&&<div className="maintenance-note" role="status">{data.settings.message}</div>}</>;
}
const kindName=(a:Award)=>a.kind==='national-all'?'전국 전체':a.kind==='national-level'?`전국 ${a.school_level}`:a.kind==='local-all'?`${a.school_district} 전체`:`${a.school_district} ${a.school_level}`;
export function TrophyCabinet(){const data=useContext(Context);const mine=data?.school;if(!mine?.totalWins)return null;const defending=data?.champions.some(s=>s.school_id===mine.schoolId);return <details className="trophy-cabinet"><summary><Crown/><b>{defending?'디펜딩 챔피언':`우승 트로피 ${mine.totalWins}`}</b><span>{mine.nationalWins?`전국 우승 ${mine.nationalWins}회`:'우승 기록 보기'}</span></summary><ul>{mine.trophies.map(a=><li key={[a.week,a.kind,a.province,a.district,a.level].join(':')}><Crown/><span>{kindName(a)}<small>{a.week} 주차 · {a.score.toLocaleString()}점</small></span><b>1위</b></li>)}</ul>{mine.totalWins>40&&<small>최근 40개 우승 기록</small>}</details>}
export function ChampionResult(){const data=useContext(Context);return data?.champions.some(s=>s.school_id===data.school?.schoolId)?<div className="defending-result"><Crown/><b>디펜딩 챔피언 · 왕좌를 지켜라!</b></div>:null}
