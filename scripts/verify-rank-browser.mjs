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
 for(const mode of ['normal','missing-api','throwing-api','pending-api','animation-off','reduced-motion']){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:mode==='reduced-motion'?'reduce':'no-preference'});
  page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(mode=>{
   localStorage.setItem('gr-school-id','B000002124');window.__waapiCalls=0;
   if(mode==='missing-api')Object.defineProperty(Element.prototype,'animate',{value:undefined,configurable:true});
   if(mode==='throwing-api')Element.prototype.animate=()=>{window.__waapiCalls++;throw Error('simulated unsupported WAAPI')};
   if(mode==='pending-api')Element.prototype.animate=()=>{window.__waapiCalls++;return{finished:new Promise(()=>{}),cancel(){}}};
  },mode);
  const rows=[rivals[0],rivals[1],own,rivals[2],rivals[3]].map((s,i)=>({...s,score:(5-i)*1000,hits:100,rank:i+1}));
  const data={school:own,week:'test',groups:[{id:'local-level',rank:3,total:40,score:3000,gap:1000,leaderboard:rows,neighbors:rows,rivals:[]}]};
  await page.route('**/api/gr',async route=>{
   const input=route.request().postDataJSON();let json={};
   if(input.action==='rankings'){await new Promise(resolve=>setTimeout(resolve,150));json=data}
   else if(input.action==='begin')json={id:'rank-regression',seed:123,token:'a'.repeat(64),version:'2026-12-clock-v3'};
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
  if(!['animation-off','reduced-motion'].includes(mode)){
   const samples=[];
   for(let i=0;i<10;i++){samples.push(await list.evaluate(e=>getComputedStyle(e).transform));await new Promise(resolve=>setTimeout(resolve,100))}
   assert(new Set(samples).size>=3,`${mode}: CSS list must physically move`);
  }
  await page.locator('.rank-reveal.is-landed').waitFor();
  assert(await list.evaluate(e=>e.isConnected),'keep the same list node throughout');
  assert.equal(await page.locator('.rank-list-track li').count(),5);
  assert.equal(await page.locator('.our-rank').count(),1);
  assert.equal(await page.locator('.rank-standing').getAttribute('aria-label'),'우리 학교 3위');
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.rank-standing')).opacity)>=.99);
  assert.equal(await page.evaluate(()=>window.__waapiCalls),0);
  assert.equal(await page.locator('[role="dialog"]').count(),0);
  // Restart repeatedly while still playing. Old deadlines must not win.
  for(let i=0;i<3;i++){await replay.tap();assert.equal(await page.locator('.rank-list-track').getAttribute('data-cycle'),String((i+1)%2));await new Promise(resolve=>setTimeout(resolve,200))}
  assert(await replay.isEnabled());
  assert(await page.locator('.rank-reveal.is-arriving').isVisible());
  await page.locator('.rank-reveal.is-landed').waitFor();
  assert(await list.evaluate(e=>getComputedStyle(e).opacity==='1'));
  assert.deepEqual(errors,[]);
  console.log(`PASS ${engine.name()} ${mode}: visible motion/recovery, unlocked replay, rapid restart, real rows`);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve))}
