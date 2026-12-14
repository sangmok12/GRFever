import {currentWeek,shiftWeek,weekChoices} from './weeks';
import {useEffect,useMemo,useRef,useState} from 'react';
import {adminCall,type AdminSession} from './admin-api';
import type {School} from './api';
import './analytics.css';
type Summary={players:number;newPlayers:number;returningPlayers:number;repeatPlayers:number;starts:number;completed:number;schools:number;hits:number;score:number;completionRate:number;replayRate:number;playsPerPlayer:number};
type Day={day:string;players:number;starts:number;completed:number};
type Region={province:string;district:string;players:number;starts:number;completed:number;schools:number;hits:number;score:number};
type SchoolRow=Omit<Region,'schools'>&{schoolId:string;name:string;level:string};
export type Analytics={week:string;days:number;asOf:string;fromAt:string;toAt:string;timeZone:string;summary:Summary;daily:Day[];regionCount:number;regions:Region[];schools:SchoolRow[]};
const number=(v:number)=>v.toLocaleString('ko-KR');
function csvCell(value:string|number){const text=String(value);return '"'+(/^[=+\-@\t\r]/.test(text)?"'"+text:text).replaceAll('"','""')+'"'}
export function analyticsCsv(data:Analytics,kind:'regions'|'schools',level=''){
 const headers=kind==='regions'?['시도','시군구','참여 브라우저','경기 시작','정상 제출','학교 수','유효 클릭','점수']:['학교','시도','시군구','학교급','참여 브라우저','경기 시작','정상 제출','유효 클릭','점수'];
 const rows=kind==='regions'?data.regions.map(r=>[r.province,r.district,r.players,r.starts,r.completed,r.schools,r.hits,r.score]):data.schools.map(r=>[r.name,r.province,r.district,r.level,r.players,r.starts,r.completed,r.hits,r.score]);
 const start=new Date(data.fromAt).toLocaleString('sv-SE',{timeZone:'Asia/Seoul'}),end=new Date(data.toAt).toLocaleString('sv-SE',{timeZone:'Asia/Seoul'});
 return '\uFEFF'+[[...headers,'대상 학교급','집계 시작(KST)','집계 끝(KST)'],...rows.map(row=>[...row,level||'전체',start,end])].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
export default function AdminAnalytics({session,schools,onUnauthorized,week,weeks,onWeekChange}:{week:string;weeks:string[];onWeekChange:(week:string)=>void;session:AdminSession;schools:School[];onUnauthorized:()=>void}){
 const [province,Province]=useState(''),[district,District]=useState(''),[level,Level]=useState(''),[reload,Reload]=useState(0),[data,Data]=useState<Analytics|null>(null),[loading,Loading]=useState(true),[error,ErrorText]=useState(''),[dayIndex,DayIndex]=useState(-1);
 const unauthorized=useRef(onUnauthorized);unauthorized.current=onUnauthorized;
 useEffect(()=>{const controller=new AbortController();Data(null);Loading(true);ErrorText('');DayIndex(-1);adminCall<Analytics>(session.token,'analytics',{week,province,district,level},controller.signal).then(d=>{if(!d.summary||!Array.isArray(d.daily)||!Array.isArray(d.regions)||!Array.isArray(d.schools))throw Error('집계 응답을 확인할 수 없습니다');Data(d)}).catch(e=>{if(e.name==='AbortError')return;if(e.status===401)unauthorized.current();else ErrorText(e.message)}).finally(()=>{if(!controller.signal.aborted)Loading(false)});return()=>controller.abort()},[session.token,week,province,district,level,reload]);
 const provinces=useMemo(()=>[...new Set(schools.map(s=>s.province))].sort((a,b)=>a.localeCompare(b,'ko')),[schools]);
 const districts=useMemo(()=>[...new Set(schools.filter(s=>s.province===province).map(s=>s.district))].sort((a,b)=>a.localeCompare(b,'ko')),[schools,province]);
 const chartMax=Math.max(1,...(data?.daily.flatMap(d=>[d.players,d.starts])||[]));
 const defaultDay=data?Math.max(0,Math.min(data.daily.length-1,Math.floor((Date.parse(data.asOf||new Date().toISOString())-Date.parse(data.fromAt))/86400000))):0;
 const selected=data?.daily[dayIndex<0?defaultDay:dayIndex];
 const localDate=(value:string)=>new Date(value).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'});
 function download(kind:'regions'|'schools',level=''){if(!data)return;const url=URL.createObjectURL(new Blob([analyticsCsv(data,kind,level)],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`gr-click-${kind}-${week}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <section className="admin-analytics" aria-label="참여 및 지역 분석">
  <div className="analytics-title"><div><h1>참여·지역 분석</h1><p>게임을 시작한 익명 브라우저 기준 · 한국시간</p></div><button aria-label="분석 새로고침" disabled={loading} onClick={()=>Reload(n=>n+1)}>↻ 새로고침</button></div>
  <div className="analytics-week-nav"><button aria-label="분석 이전 주차" onClick={()=>onWeekChange(shiftWeek(week,-1))}>‹ 이전 주</button><button aria-label="분석 다음 주차" disabled={week>=currentWeek()} onClick={()=>onWeekChange(shiftWeek(week,1))}>다음 주 ›</button>{week!==currentWeek()&&<button onClick={()=>onWeekChange(currentWeek())}>이번 주</button>}</div>
  <div className="analytics-filters"><label>주차<select aria-label="분석 주차" value={week} onChange={e=>onWeekChange(e.target.value)}>{weekChoices([...weeks,week]).map(w=><option key={w} value={w}>{w}{w===currentWeek()?' · 이번 주':''}</option>)}</select></label><label>시도<select aria-label="시도" value={province} onChange={e=>{Province(e.target.value);District('')}}><option value="">전국</option>{provinces.map(p=><option key={p}>{p}</option>)}</select></label><label>시군구<select aria-label="시군구" value={district} disabled={!province} onChange={e=>District(e.target.value)}><option value="">전체 시군구</option>{districts.map(d=><option key={d}>{d}</option>)}</select></label><label>학교급<select aria-label="학교급" value={level} onChange={e=>Level(e.target.value)}><option value="">전체</option>{['초등학교','중학교','고등학교'].map(l=><option key={l}>{l}</option>)}</select></label></div>
  {(province||district||level)&&<button className="analytics-reset" onClick={()=>{Province('');District('');Level('')}}>전국 전체로</button>}
  {error?<div className="admin-error" role="alert">{error}<button onClick={()=>Reload(n=>n+1)}>다시 시도</button></div>:loading?<div className="analytics-loading" role="status">활동 집계 중…</div>:data&&<>
   <p className="analytics-period">{localDate(data.fromAt)} 00:00 ~ {localDate(data.toAt)} 00:00 미만 · KST{week===currentWeek()?' · 현재까지':''}{province&&` · ${province} ${district}`}{level&&` · ${level}`}</p>
   <div className="analytics-cards">
    <article className="analytics-primary"><span>참여 브라우저</span><strong>{number(data.summary.players)}</strong><small>주차 내 중복 제거</small></article>
    <article><span>신규 참여</span><strong>{number(data.summary.newPlayers)}</strong><small>서비스 첫 게임이 기간 내</small></article>
    <article><span>기존 참여</span><strong>{number(data.summary.returningPlayers)}</strong><small>기간 이전에 첫 게임</small></article>
    <article><span>재도전율</span><strong>{data.summary.replayRate}<small>%</small></strong><small>{number(data.summary.repeatPlayers)}개 브라우저가 2판 이상</small></article>
    <article><span>경기 시작</span><strong>{number(data.summary.starts)}</strong><small>1개 브라우저당 {data.summary.playsPerPlayer}판</small></article>
    <article><span>경기 완료율</span><strong>{data.summary.completionRate}<small>%</small></strong><small>정상 제출 {number(data.summary.completed)}판</small></article>
   </div>
   {!data.summary.starts&&<div className="analytics-empty">선택한 조건에 경기 시작 기록이 없습니다.</div>}
   <section className="analytics-daily" aria-label="일별 활동"><div className="analytics-heading"><h2>일별 참여 추이</h2><div className="analytics-legend"><span><i/>참여 브라우저</span><span><i/>경기 시작</span></div></div><div className="analytics-chart-scroll"><div className="analytics-chart" role="group" aria-label="일별 참여 브라우저와 경기 시작">{data.daily.map((d,i)=><button key={d.day} className="analytics-day" aria-label={`${d.day} 참여 ${d.players}, 경기 ${d.starts}`} aria-pressed={(dayIndex<0?defaultDay:dayIndex)===i} onClick={()=>DayIndex(i)} title={`${d.day}\n참여 브라우저 ${d.players}\n시작 ${d.starts} · 완료 ${d.completed}`}><span className="analytics-bars"><i style={{height:`${d.players/chartMax*100}%`}}/><i style={{height:`${d.starts/chartMax*100}%`}}/></span><small>{d.day.slice(5).replace('-','.')}</small></button>)}</div></div><p className="analytics-day-detail" role="status">{selected&&`${selected.day} · 참여 ${number(selected.players)} · 시작 ${number(selected.starts)} · 완료 ${number(selected.completed)}`}</p></section>
   <section aria-label="지역별 활동"><div className="analytics-heading"><h2>지역별 활동 <small>선택한 학교 소재지</small></h2><button disabled={!data.regions.length} onClick={()=>download('regions')}>지역 CSV</button></div><div className="admin-table-wrap"><table><thead><tr><th>시도 · 시군구</th><th>참여 브라우저</th><th>경기 시작</th><th>정상 제출</th><th>참여 학교</th><th>유효 클릭</th></tr></thead><tbody>{data.regions.map(r=><tr key={r.province+':'+r.district}><td><button className="analytics-drill" onClick={()=>{Province(r.province);District(r.district)}}>{r.province} {r.district} ↗</button></td><td>{number(r.players)}</td><td>{number(r.starts)}</td><td>{number(r.completed)}</td><td>{number(r.schools)}</td><td>{number(r.hits)}</td></tr>)}</tbody></table></div><p className="analytics-caption">참여 브라우저 순 · {data.regionCount>50?`${data.regionCount}개 지역 중 상위 50개`:`${data.regionCount}개 지역`}</p></section>
   <section aria-label="학교별 활동"><div className="analytics-heading"><h2>학교별 활동 <small>상위 50개</small></h2><button disabled={!data.schools.length} onClick={()=>download('schools')}>학교 CSV</button></div><div className="admin-table-wrap"><table><thead><tr><th>학교</th><th>지역 · 학교급</th><th>참여 브라우저</th><th>경기 시작</th><th>정상 제출</th><th>점수</th></tr></thead><tbody>{data.schools.map(s=><tr key={s.schoolId}><td>{s.name}</td><td>{s.district} · {s.level}</td><td>{number(s.players)}</td><td>{number(s.starts)}</td><td>{number(s.completed)}</td><td>{number(s.score)}</td></tr>)}</tbody></table></div></section>
   <div className="analytics-footstats"><span>참여 학교 <b>{number(data.summary.schools)}</b></span><span>유효 클릭 <b>{number(data.summary.hits)}</b></span><span>플레이 점수 <b>{number(data.summary.score)}</b></span></div>
   <details className="analytics-definitions"><summary>집계 기준</summary><ul><li>참여 수는 게임 시작에 사용된 익명 브라우저 식별값 기준입니다. 학생·사람 수와 같지 않으며, 브라우저 변경이나 저장소 삭제 시 새 참여로 잡힐 수 있습니다.</li><li>지역은 선택한 학교 주소입니다. 이용자의 현재 위치나 IP 위치를 수집·분석하지 않습니다.</li><li>중도 종료도 경기 시작에 포함합니다. 정상 제출만 완료·클릭·점수에 반영하며, 관리자 제외 경기는 모든 집계에서 뺍니다.</li><li>같은 브라우저가 여러 날짜·지역·학교에서 참여할 수 있으므로 일별·지역별·학교별 참여 수를 합쳐 전체 참여 수로 해석하면 안 됩니다.</li><li>관리자 가감 점수는 참여 분석의 플레이 점수에 포함되지 않습니다.</li><li>방문만 하고 게임을 시작하지 않은 이용자와 광고 노출·수익은 이 화면에 포함되지 않습니다.</li></ul></details>
  </>}
 </section>;
}
