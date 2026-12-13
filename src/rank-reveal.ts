import type {RankGroup,RankSchool} from './api';
export function rankWindow(group:RankGroup,schoolId:string):RankSchool[]{
 const seen=new Set<string>();
 const rows=(group.neighbors??group.leaderboard).filter(s=>{if(seen.has(s.id)||(!s.score&&s.id!==schoolId))return false;seen.add(s.id);return true});
 rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id));
 const mine=rows.findIndex(s=>s.id===schoolId);if(mine<0)return [];
 const start=Math.max(0,Math.min(mine-2,rows.length-5));return rows.slice(start,start+5);
}
// Short accelerating ticks, a rising shimmer, then a landing chord.
export function playRankReveal(ctx:AudioContext):()=>void{
 const nodes:OscillatorNode[]=[];const gains:GainNode[]=[];const now=ctx.currentTime;
 const note=(at:number,hz:number,duration:number,volume:number,type:OscillatorType)=>{
  const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,at);g.gain.setValueAtTime(.001,at);g.gain.linearRampToValueAtTime(volume,at+.008);g.gain.exponentialRampToValueAtTime(.001,at+duration);o.connect(g);g.connect(ctx.destination);o.start(at);o.stop(at+duration+.02);nodes.push(o);gains.push(g);
 };
 for(let i=0;i<22;i++)note(now+i*.055+i*i*.0012,450+(i%5)*75,.04,.035,'square');
 [523,659,784,1047,1319,1568].forEach((f,i)=>note(now+1.35+i*.065,f,.24,.06,'triangle'));
 [523,659,784,1047].forEach(f=>note(now+1.9,f,.5,.045,'triangle'));
 return()=>{nodes.forEach(o=>{try{o.stop()}catch{}o.disconnect()});gains.forEach(g=>g.disconnect())};
}
