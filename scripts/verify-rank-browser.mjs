// npm run test:browser (install once: npx playwright install chromium webkit)
// GR_BROWSER=webkit selects the Safari-family engine. GR_CHROMIUM_PATH can
// select a system Chromium on managed development machines.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preview} from 'vite';
import {chromium,webkit} from 'playwright';
import './restore-schools.mjs';
const {schools}=JSON.parse(await readFile('public/schools.json','utf8'));
const own=schools.find(s=>s.id==='B000002124');
const rivals=schools.filter(s=>s.id!==own.id&&s.province===own.province&&s.district===own.district&&s.level===own.level).slice(0,4);
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const port=server.httpServer.address().port;
const engine=process.env.GR_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(engine===chromium&&process.env.GR_CHROMIUM_PATH?{executablePath:process.env.GR_CHROMIUM_PATH,args:['--no-sandbox']}:{});
try{
 const modes=['normal','one-school','missing-api','throwing-api','pending-api','animation-off','reduced-motion'];
 if(process.env.GR_CASE)assert(modes.includes(process.env.GR_CASE),'unknown GR_CASE');
 for(const mode of modes){
  if(process.env.GR_CASE&&mode!==process.env.GR_CASE)continue;
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:mode==='reduced-motion'?'reduce':'no-preference'});
  page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(mode=>{
   localStorage.setItem('gr-school-id','B000002124');window.__waapiCalls=0;
   if(mode==='missing-api')Object.defineProperty(Element.prototype,'animate',{value:undefined,configurable:true});
   if(mode==='throwing-api')Element.prototype.animate=()=>{window.__waapiCalls++;throw Error('simulated unsupported WAAPI')};
   if(mode==='pending-api')Element.prototype.animate=()=>{window.__waapiCalls++;return{finished:new Promise(()=>{}),cancel(){}}};
  },mode);
  const pool=mode==='one-school'?[own]:[rivals[0],rivals[1],own,rivals[2],rivals[3]];
  const rows=pool.map((s,i)=>({...s,score:(pool.length-i)*1000,hits:100,rank:i+1}));
  const me=rows.find(s=>s.id===own.id);
  const data={school:own,week:'test',groups:[{id:'local-level',rank:me.rank,total:40,score:me.score,gap:me.rank===1?0:1000,leaderboard:rows,neighbors:rows,rivals:[]}]};
  await page.route('**/api/gr',async route=>{
   const input=route.request().postDataJSON();let json={};
   if(input.action==='rankings'){await new Promise(resolve=>setTimeout(resolve,150));json=data}
   else if(input.action==='begin')json={id:'rank-regression',seed:123,token:'a'.repeat(64),version:'2026-12-fever-exit-v4'};
   else if(input.action==='submit')json={score:300,hits:0,bonus:300};
   else if(input.action==='watchlist')json=[];
   else json={page:0,total:12004,rows,podium:rows.slice(0,3),filteredTotal:5};
   await route.fulfill({json});
  });
  await page.goto(`http://127.0.0.1:${port}/`);
  if(mode==='animation-off')await page.addStyleTag({content:'*{animation:none!important}'});
  await page.getByRole('button',{name:'학교 변경',exact:true}).waitFor();
  await page.getByRole('button',{name:'게임 시작',exact:true}).tap();
  await page.locator('.target').first().waitFor();
  // End a real round with touch input, without a virtual animation clock.
  await new Promise(resolve=>setTimeout(resolve,800));
  for(let i=0;i<3;i++){
   const red=await page.locator('.danger').first().boundingBox();
   await page.touchscreen.tap(red.x+red.width/2,red.y+red.height/2);
   if(i<2)await new Promise(resolve=>setTimeout(resolve,700));
  }
  await page.locator('.rank-list-track').waitFor();
  const replay=page.getByRole('button',{name:'순위 다시 보기',exact:true});
  assert(await replay.isEnabled(),'replay must never wait on animation completion');
  const list=await page.locator('.rank-list-track').elementHandle();
  const reel=page.locator('.rank-reel-track');
  const metrics=await reel.evaluate(e=>({distance:e.querySelector('.rank-final-segment').offsetTop,pitch:e.querySelector('.rank-reel-cycle').offsetHeight,row:e.querySelector('.rank-row').offsetHeight}));
  assert(metrics.distance>=metrics.pitch*3,'must make multiple complete reel turns');
  if(mode!=='animation-off'){
   const samples=[];
   for(let i=0;i<33;i++){
    samples.push(await reel.evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).m42));
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   const travel=Math.max(...samples)-Math.min(...samples);
   assert(travel>metrics.pitch*2,`${mode}: must scroll whole cycles, not fade/slide a little`);
   const deltas=samples.slice(1).map((y,i)=>Math.abs(y-samples[i]));
   const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
   assert(median(deltas.slice(0,8))>median(deltas.slice(-5))*2,`${mode}: reel must visibly slow down`);
  }
  await page.locator('.rank-reveal.is-landed').waitFor();
  assert(await list.evaluate(e=>e.isConnected),'keep the same list node throughout');
  const finalOffset=await reel.evaluate(e=>({actual:new DOMMatrix(getComputedStyle(e).transform).m42,wanted:-e.querySelector('.rank-final-segment').offsetTop}));
  assert(Math.abs(finalOffset.actual-finalOffset.wanted)<1,'reel must stop at the exact final list');
  const schoolRows=await page.locator('.rank-list-track li').evaluateAll(elements=>elements.map(e=>({id:e.dataset.schoolId,top:e.getBoundingClientRect().top,bottom:e.getBoundingClientRect().bottom})));
  assert.equal(new Set(schoolRows.map(s=>s.id)).size,rows.length);
  const windowRect=await page.locator('.rank-viewport').boundingBox();
  assert(schoolRows.every(s=>s.top>=windowRect.y&&s.bottom<=windowRect.y+windowRect.height),'all actual neighbors remain visible at stop');
  assert.equal(await page.locator('.rank-list-track li').count(),rows.length);
  assert.equal(await page.locator('.our-rank').count(),1);
  assert.equal(await page.locator('.rank-reel-loops').evaluate(e=>getComputedStyle(e).visibility),'hidden');
  assert.equal(await page.locator('.rank-standing').getAttribute('aria-label'),`우리 학교 ${me.rank}위`);
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.rank-standing')).opacity)>=.99);
  assert.equal(await page.evaluate(()=>window.__waapiCalls),0);
  assert.equal(await page.locator('[role="dialog"]').count(),0);
  // Restart repeatedly while still playing. Old deadlines must not win.
  for(let i=0;i<3;i++){await replay.tap();assert.equal(await page.locator('.rank-reel-track').getAttribute('data-cycle'),String((i+1)%2));await new Promise(resolve=>setTimeout(resolve,200))}
  assert(await replay.isEnabled());
  assert(await page.locator('.rank-reveal.is-arriving').isVisible());
  await page.locator('.rank-reveal.is-landed').waitFor();
  assert(await list.evaluate(e=>getComputedStyle(e).opacity==='1'));
  assert.deepEqual(errors,[]);
  console.log(`PASS ${engine.name()} ${mode}: multi-turn reel, deceleration, exact stop, rapid touch replay`);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve))}
