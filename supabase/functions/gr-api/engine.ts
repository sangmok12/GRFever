export const COLS=6,ROWS=4,DURATION=60;
export type Hazard={x:number;y:number;w:number;h:number};
export function hazardsAt(t:number):Hazard[]{const n=t<20?2:t<40?3:4;return Array.from({length:n},(_,i)=>{const growth=1+Math.max(0,Math.min(1,(t-20)/30))*(i===0?.2:.16),w=1.18*growth,h=.9*growth;const speed=.48+Math.min(t,40)*.003;return{x:(Math.sin(t*speed*(i%2?-.92:1)+i*2.4)+1)/2*(COLS-w),y:(Math.sin(t*speed*.73+i*1.8)+1)/2*(ROWS-h),w,h}})}
export function allTargetsCovered(targets:Target[],t:number){const hs=hazardsAt(t);return targets.every(v=>hs.some(h=>contains(h,v.cell%COLS+.5,Math.floor(v.cell/COLS)+.5)))}

export function contains(h:Hazard,x:number,y:number){return x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h}
export function chooseTarget(old:number,t:number,rng=Math.random,excluded:number[]=[]){const hs=hazardsAt(t);let options=Array.from({length:COLS*ROWS},(_,i)=>i).filter(i=>i!==old&&!excluded.includes(i)&&Math.hypot(i%COLS-old%COLS,Math.floor(i/COLS)-Math.floor(old/COLS))>=2&&hs.every(h=>!contains({x:h.x-.35,y:h.y-.35,w:h.w+.7,h:h.h+.7},i%COLS+.5,Math.floor(i/COLS)+.5)));if(!options.length)options=Array.from({length:24},(_,i)=>i).filter(i=>i!==old&&!excluded.includes(i)&&hs.every(h=>!contains(h,i%6+.5,Math.floor(i/6)+.5)));return options[Math.floor(rng()*options.length)]??Array.from({length:24},(_,i)=>i).find(i=>i!==old&&!excluded.includes(i))!}

export function comboMultiplier(combo:number){return combo>=20?4:combo>=10?3:combo>=5?2:1}
export function clickPoints(combo:number){return 10*comboMultiplier(combo)}
export function heartBonus(lives:number,completed:boolean){return completed?Math.max(0,Math.min(3,lives))*100:0}

export type Target={cell:number;id:number};
export function initialTargets(rng=Math.random):Target[]{const a=chooseTarget(-12,0,rng);return[{cell:a,id:0},{cell:chooseTarget(a,0,rng,[a]),id:1}]}
export function replaceTarget(targets:Target[],index:number,t:number,id:number,rng=Math.random):Target[]{return targets.map((target,i)=>i===index?{cell:chooseTarget(target.cell,t,rng,targets.map(v=>v.cell)),id}:target)}

export const ENGINE_VERSION="2026-12-fever-exit-v4";
export function seededRandom(seed:number){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296}}

export const FEVER_COMBO=20,FEVER_DURATION=10;
export type FeverState={targets:Target[];serial:number;feverUntil:number;feverCharge:number};
export function expireFever(s:FeverState,t:number){if(s.feverUntil>0&&t>=s.feverUntil){s.feverUntil=0;s.feverCharge=0}return s.feverUntil>t}
/** One deterministic transition shared by the live game and server replay. */
export function hitTarget(s:FeverState,index:number,t:number,rng:()=>number,enabled=true){
 const active=expireFever(s,t);
 // Retire only the successfully tapped tile; never remove a tile on a timer.
 if(!active&&s.targets.length>2)s.targets=s.targets.filter((_,i)=>i!==index);
 else s.targets=replaceTarget(s.targets,index,t,s.serial++,rng);
 if(enabled&&!active&&++s.feverCharge>=FEVER_COMBO){s.feverUntil=t+FEVER_DURATION;s.targets=[...s.targets,{cell:chooseTarget(-12,t,rng,s.targets.map(v=>v.cell)),id:s.serial++}];return true}
 return false;
}

export type ClockState={timeBonus:number;timePenalty:number};
export const MAX_TIME_BONUS=3,TIME_COMBO_STEP=30;
export function roundDuration(s:ClockState){return DURATION+s.timeBonus-s.timePenalty}
export function awardComboTime(s:ClockState,combo:number){if(s.timeBonus<MAX_TIME_BONUS&&combo>=(s.timeBonus+1)*TIME_COMBO_STEP){s.timeBonus++;return true}return false}
