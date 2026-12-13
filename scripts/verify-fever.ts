import * as legacyEngine from '../supabase/functions/gr-api/engine-v3.ts';
import assert from 'node:assert/strict';
import {seededRandom,initialTargets,hitTarget,expireFever,contains,hazardsAt,allTargetsCovered,replaceTarget,clickPoints,heartBonus} from '../src/engine.ts';
import {replay,type InputEvent} from '../supabase/functions/gr-api/replay.ts';
const rng=seededRandom(3),f={targets:initialTargets(rng),serial:2,feverUntil:0,feverCharge:0};
for(let i=1;i<=19;i++){assert.equal(hitTarget(f,0,i/10,rng),false);assert.equal(f.targets.length,2)}
assert.equal(hitTarget(f,0,2,rng),true);assert.equal(f.targets.length,3);assert.equal(new Set(f.targets.map(v=>v.cell)).size,3);assert.equal(f.feverUntil,12);
assert.equal(expireFever(f,11.999),true);assert.equal(f.targets.length,3);assert.equal(expireFever(f,12),false);assert.equal(f.targets.length,3);assert.equal(f.feverCharge,0);
let feverEntries=0,rescues=0;
for(const legacy of [false,true])for(let seed=1;seed<=60;seed++){
 const {seededRandom,initialTargets,hitTarget,expireFever,contains,hazardsAt,allTargetsCovered,replaceTarget,clickPoints,heartBonus}=legacyEngine;
 const random=seededRandom(seed),s={targets:initialTargets(random),serial:2,feverUntil:0,feverCharge:0};let combo=0,lives=3,score=0,hits=0,cooldown=0,blocked:number|null=null;const events:InputEvent[]=[];
 for(let ms=0;ms<60000;ms+=10){const t=ms/1000;expireFever(s,t);if(allTargetsCovered(s.targets,t)){if(blocked===null)blocked=t;else if(t-blocked>.45){events.push({t:ms,kind:'rescue'});s.targets=replaceTarget(s.targets,0,t,s.serial++,random);blocked=null;rescues++}}else blocked=null;
 if(ms<650||ms%170||t<cooldown)continue;
 const safe=s.targets.findIndex(v=>hazardsAt(t).every(h=>!contains(h,v.cell%6+.5,Math.floor(v.cell/6)+.5)));if(safe<0)continue;
 let x=s.targets[safe].cell%6+.5,y=Math.floor(s.targets[safe].cell/6)+.5;
 // Every third run breaks the combo; most runs exercise multiple fever windows.
 if(seed%3===0&&ms%1190===0){const empty=Array.from({length:24},(_,i)=>i).find(i=>!s.targets.some(v=>v.cell===i)&&hazardsAt(t).every(h=>!contains(h,i%6+.5,Math.floor(i/6)+.5)));if(empty!==undefined){x=empty%6+.5;y=Math.floor(empty/6)+.5}}
 events.push({t:ms,x,y});const index=s.targets.findIndex(v=>v.cell===Math.floor(y)*6+Math.floor(x));
 if(hazardsAt(t).some(h=>contains(h,x,y))){lives--;combo=0;if(!s.feverUntil)s.feverCharge=0;cooldown=t+.65}else if(index>=0){combo++;hits++;score+=clickPoints(combo);if(hitTarget(s,index,t,random,!legacy))feverEntries++}else{combo=0;if(!s.feverUntil)s.feverCharge=0}
 assert.ok(s.targets.length===2||s.targets.length===3);assert.equal(new Set(s.targets.map(v=>v.cell)).size,s.targets.length);
 }
 assert.deepEqual(replay(seed,events,60000,!legacy),{score:score+heartBonus(lives,true),hits,bonus:heartBonus(lives,true),lives});
}
assert.ok(feverEntries>100);assert.throws(()=>replay(1,[],1000));console.log(`PASS: fever boundary, unique targets, expiry, 120 replay parity runs (${feverEntries} ignitions, ${rescues} rescues), legacy support, invalid ending`);

// Every possible tile remains hittable after expiry; drain exactly the chosen one.
for(const clicked of [0,1,2]){
 const r=seededRandom(33),state={targets:initialTargets(r),serial:2,feverUntil:0,feverCharge:0};
 for(let i=0;i<20;i++)hitTarget(state,0,1+i*.1,r);
 const until=state.feverUntil,before=state.targets.map(t=>({...t})),serial=state.serial;
 assert(expireFever(state,until-.001));assert(!expireFever(state,until));
 assert.deepEqual(state.targets,before);assert(!expireFever(state,until+2));assert.deepEqual(state.targets,before);
 let draws=0;assert(!hitTarget(state,clicked,until+2,()=>{draws++;return .5}));
 assert.deepEqual(state.targets,before.filter((_,i)=>i!==clicked));
 assert.equal(state.serial,serial);assert.equal(draws,0);assert.equal(state.feverCharge,1);
 hitTarget(state,0,until+2.1,r);assert.equal(state.targets.length,2);
}
// New generation must preserve RNG parity and support repeated fever windows.
const f2rng=seededRandom(4),f2={targets:initialTargets(f2rng),serial:2,feverUntil:0,feverCharge:0};
for(let i=0;i<20;i++)hitTarget(f2,0,i*.1,f2rng);
const end=f2.feverUntil;expireFever(f2,end);hitTarget(f2,0,end+.1,f2rng);
for(let i=1;i<20;i++)hitTarget(f2,0,end+.1+i*.1,f2rng);
assert.equal(f2.targets.length,3);assert(f2.feverUntil>end);
console.log('PASS v4 fever exit: all three tiles survive until hit; only tapped tile retires; untouched positions and RNG stay fixed; fever re-entry');
