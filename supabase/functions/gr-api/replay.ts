import {replay as previousReplay} from './replay-v3.ts';
import {initialTargets,replaceTarget,seededRandom,hazardsAt,contains,allTargetsCovered,clickPoints,heartBonus,expireFever,hitTarget,roundDuration,awardComboTime,ENGINE_VERSION} from './engine.ts';
export type InputEvent={t:number;x?:number;y?:number;kind?:'rescue'};
export function replay(seed:number,events:InputEvent[],endedMs:number,version:string|boolean=ENGINE_VERSION){
 if(typeof version==='boolean'||['2026-12-school-v1','2026-12-fever-v2','2026-12-clock-v3'].includes(version))return previousReplay(seed,events,endedMs,version);
 if(version!==ENGINE_VERSION)throw Error('게임 버전 오류');
 if(!Array.isArray(events)||events.length>2200||!Number.isFinite(endedMs)||endedMs<0||endedMs>63000)throw Error('경기 기록이 올바르지 않습니다');
 const rng=seededRandom(seed),s={targets:initialTargets(rng),serial:2,feverUntil:0,feverCharge:0,timeBonus:0,timePenalty:0};let lives=3,combo=0,hits=0,score=0,previous=-1,cooldown=0,windowCount=0,windowAt=0,terminal:number|null=null;
 for(const e of events){if(!e||!Number.isFinite(e.t)||e.t<previous||e.t>endedMs||e.t>=roundDuration(s)*1000||terminal!==null)throw Error('경기 시간 순서 오류');previous=e.t;const t=e.t/1000;expireFever(s,t);
 if(e.kind==='rescue'){if(!allTargetsCovered(s.targets,t))throw Error('잘못된 목표 이동');s.targets=replaceTarget(s.targets,0,t,s.serial++,rng);continue}
 if(e.t-windowAt>=1000){windowAt=e.t;windowCount=0}if(++windowCount>35)throw Error('입력 속도가 너무 빠릅니다');
 if(!Number.isFinite(e.x)||!Number.isFinite(e.y)||e.x!<0||e.x!>=6||e.y!<0||e.y!>=4||t<cooldown)throw Error('잘못된 입력 위치');
 const x=e.x!,y=e.y!,index=s.targets.findIndex(v=>v.cell===Math.floor(y)*6+Math.floor(x));
 if(hazardsAt(t).some(h=>contains(h,x,y))){lives--;combo=0;s.timePenalty++;if(!s.feverUntil)s.feverCharge=0;cooldown=t+.65;if(lives<=0||t>=roundDuration(s))terminal=e.t}
 else if(index>=0){hits++;combo++;score+=clickPoints(combo);awardComboTime(s,combo);hitTarget(s,index,t,rng)}
 else{combo=0;if(!s.feverUntil)s.feverCharge=0}
 }
 if(terminal!==null?Math.abs(endedMs-terminal)>100:Math.abs(endedMs-roundDuration(s)*1000)>.01)throw Error('경기 종료 시간 오류');
 const bonus=heartBonus(lives,endedMs>=roundDuration(s)*1000);return{score:score+bonus,hits,bonus,lives};
}
