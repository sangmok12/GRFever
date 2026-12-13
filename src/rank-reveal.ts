import type {RankGroup,RankSchool} from './api';
export function rankWindow(group:RankGroup,schoolId:string):RankSchool[]{
 const seen=new Set<string>();
 const rows=(group.neighbors??group.leaderboard).filter(s=>{if(seen.has(s.id)||(!s.score&&s.id!==schoolId))return false;seen.add(s.id);return true});
 rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id));
 const mine=rows.findIndex(s=>s.id===schoolId);if(mine<0)return [];
 const start=Math.max(0,Math.min(mine-2,rows.length-5));return rows.slice(start,start+5);
}
// The movement and the sound share one landing time.
export const RANK_MOTION_MS=1800;
export function playRankReveal(ctx:AudioContext):()=>void{
 const nodes:OscillatorNode[]=[];const gains:GainNode[]=[];const now=ctx.currentTime;
 const note=(at:number,hz:number,duration:number,volume:number,type:OscillatorType)=>{
  const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,at);g.gain.setValueAtTime(.001,at);g.gain.linearRampToValueAtTime(volume,at+.012);g.gain.exponentialRampToValueAtTime(.001,at+duration);o.connect(g);g.connect(ctx.destination);o.start(at);o.stop(at+duration+.02);nodes.push(o);gains.push(g);
 };
 // A light rising sweep follows the cards, then resolves at the real rank.
 [392,523,659,784,1047].forEach((f,i)=>note(now+.12+i*.085,f,.2,.025,'triangle'));
 [.76,1.03,1.34].forEach((t,i)=>note(now+t,740+i*90,.035,.016,'sine'));
 const landing=now+RANK_MOTION_MS/1000;
 note(landing,98,.22,.055,'sine');
 [523,659,784,1047].forEach((f,i)=>note(landing+i*.025,f,.62,.032,'triangle'));
 note(landing+.13,1568,.7,.02,'sine');
 return()=>{nodes.forEach(o=>{try{o.stop()}catch{}o.disconnect()});gains.forEach(g=>g.disconnect())};
}
