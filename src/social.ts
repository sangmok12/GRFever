import type {Rankings, RankSchool, School} from './api';
export function shortSchoolName(name:string){return name.replace(/^서울(?=.+(?:초등학교|중학교|고등학교)$)/,'').replace(/초등학교$/,'초').replace(/중학교$/,'중').replace(/고등학교$/,'고')}
const groups=['local-level','local-all','national-level','national-all'];
export function rivalCaption(rival:RankSchool, ranks:Rankings){
 const group=groups.map(id=>ranks.groups.find(g=>g.id===id)).find(g=>g?.leaderboard.some(s=>s.id===rival.id));
 const area=group?.id.startsWith('local')?'동네':'전국';
 const level=group?.id.endsWith('level')?rival.level.replace('등학교','').replace('학교',''):'';
 const rank=rival.rank;
 let relation='추월 목표';
 if(!rank)relation='첫 기록 대기';
 else if(rank===1)relation='1등 학교';
 else if(group?.rank){const gap=rank-group.rank;relation=gap===0?'공동 순위':gap===-1?'바로 앞':gap===1?'바로 뒤':gap>0?'따라오는 중':'추월 목표'}
 return {rankText:`${area}${level?' '+level:''} · ${rank?rank+'위':'순위 미정'}`,relation};
}
export type ShareMode='help'|'tease';
export function resultShare(school:School,score:number,mode:ShareMode,origin:string){
 const url=new URL('/',origin);url.searchParams.set('school',school.id);url.searchParams.set('invite',mode);
 const points=score.toLocaleString('ko-KR');
 return {title:'GR CLICK · '+school.name,text:mode==='help'?`${school.name} 지원 요청! 내가 ${points}점 보탰다 🔥 같이 우리 학교 순위 올리자!`:`${school.name}에서 ${points}점 찍었다 😎 이 점수 넘을 수 있어? GR CLICK 한 판 붙자!`,url:url.toString()};
}
