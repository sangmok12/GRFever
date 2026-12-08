import assert from 'node:assert/strict';
import {seededRandom,initialTargets,hitTarget,expireFever,contains,hazardsAt,allTargetsCovered,replaceTarget,clickPoints,heartBonus,roundDuration,awardComboTime} from '../src/engine.ts';
import {replay,type InputEvent} from '../supabase/functions/gr-api/replay.ts';
const c={timeBonus:0,timePenalty:0};assert.equal(awardComboTime(c,29),false);assert.equal(awardComboTime(c,30),true);assert.equal(awardComboTime(c,30),false);assert.equal(awardComboTime(c,30),false);assert.equal(awardComboTime(c,59),false);assert.equal(awardComboTime(c,60),true);assert.equal(awardComboTime(c,90),true);assert.equal(awardComboTime(c,120),false);assert.equal(roundDuration(c),63);c.timePenalty++;assert.equal(roundDuration(c),62);
let awards=0,penalties=0,early=0;
for(let seed=1;seed<=90;seed++){
 const random=seededRandom(seed),s={targets:initialTargets(random),serial:2,feverUntil:0,feverCharge:0,timeBonus:0,timePenalty:0};let combo=0,lives=3,score=0,hits=0,cooldown=0,blocked:number|null=null,ended=60000;const events:InputEvent[]=[];
 for(let ms=0;ms<=63000;ms+=10){const t=ms/1000;if(t>=roundDuration(s)){ended=roundDuration(s)*1000;break}expireFever(s,t);
 if(allTargetsCovered(s.targets,t)){if(blocked===null)blocked=t;else if(t-blocked>.45){events.push({t:ms,kind:'rescue'});s.targets=replaceTarget(s.targets,0,t,s.serial++,random);blocked=null}}else blocked=null;
 if(ms<650||ms%170||t<cooldown)continue;
 const safe=s.targets.findIndex(v=>hazardsAt(t).every(h=>!contains(h,v.cell%6+.5,Math.floor(v.cell/6)+.5)));if(safe<0)continue;
 let x=s.targets[safe].cell%6+.5,y=Math.floor(s.targets[safe].cell/6)+.5;
 if(seed%3===0&&ms%1190===0){const empty=Array.from({length:24},(_,i)=>i).find(i=>!s.targets.some(v=>v.cell===i)&&hazardsAt(t).every(h=>!contains(h,i%6+.5,Math.floor(i/6)+.5)));if(empty!==undefined){x=empty%6+.5;y=Math.floor(empty/6)+.5}}
 if(seed%5===0&&ms>11000&&ms<14500&&ms%850===0){const h=hazardsAt(t)[0];x=h.x+h.w/2;y=h.y+h.h/2}
 events.push({t:ms,x,y});const index=s.targets.findIndex(v=>v.cell===Math.floor(y)*6+Math.floor(x));
 if(hazardsAt(t).some(h=>contains(h,x,y))){lives--;combo=0;s.timePenalty++;penalties++;if(!s.feverUntil)s.feverCharge=0;cooldown=t+.65;if(lives<=0||t>=roundDuration(s)){ended=ms;early++;break}}
 else if(index>=0){combo++;hits++;score+=clickPoints(combo);if(awardComboTime(s,combo))awards++;hitTarget(s,index,t,random)}else{combo=0;if(!s.feverUntil)s.feverCharge=0}
 }
 assert.ok(ended<=63000);const expected={score:score+heartBonus(lives,ended>=roundDuration(s)*1000),hits,bonus:heartBonus(lives,ended>=roundDuration(s)*1000),lives};assert.deepEqual(replay(seed,events,ended),expected);
}
// A late red block can consume the last fraction of a second with hearts left.
const h=hazardsAt(59.5)[0],late=[{t:59500,x:h.x+h.w/2,y:h.y+h.h/2}];assert.deepEqual(replay(3,late,59500),{score:200,hits:0,bonus:200,lives:2});assert.throws(()=>replay(3,[...late,{t:59501,x:0,y:0}],59501));
assert.throws(()=>replay(2,[],63000));assert.throws(()=>replay(2,[],59000));assert.throws(()=>replay(2,[],64000));assert.deepEqual(replay(2,[],60000),{score:300,hits:0,bonus:300,lives:3});
console.log(`PASS: 30/60/90 once-only rewards; cap 63 seconds; 90 replay parity rounds (${awards} bonuses, ${penalties} penalties, ${early} early endings); late-red timeout; forged duration rejection`);
