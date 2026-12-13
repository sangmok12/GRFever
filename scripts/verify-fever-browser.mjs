import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preview} from 'vite';
import {chromium,webkit} from 'playwright';
const {schools}=JSON.parse(await readFile('public/schools.json','utf8'));const school=schools.find(s=>s.id==='B000002124');
const server=await preview({preview:{host:'127.0.0.1',port:0}}),base=`http://127.0.0.1:${server.httpServer.address().port}`;
const engine=process.env.GR_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(engine===chromium&&process.env.GR_CHROMIUM_PATH?{executablePath:process.env.GR_CHROMIUM_PATH,args:['--no-sandbox']}:{});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>localStorage.setItem('gr-school-id','B000002124'));
 await page.route('**/api/gr',async r=>{const d=r.request().postDataJSON();let json={};if(d.action==='begin')json={id:'fever-transition',seed:123,token:'a'.repeat(64),version:'2026-12-fever-exit-v4'};else if(d.action==='rankings')json={school,groups:[],week:'test'};else if(d.action==='champions')json={week:'test',closed:false,champions:[],localChampions:[],school:null,settings:{maintenance:false,message:''}};else if(d.action==='watchlist')json=[];else json={page:0,rows:[],podium:[],filteredTotal:0};await r.fulfill({json})});
 await page.goto(base);await page.getByRole('button',{name:'학교 변경',exact:true}).waitFor();await page.getByRole('button',{name:'게임 시작',exact:true}).tap();await page.locator('.target').first().waitFor();await new Promise(r=>setTimeout(r,750));
 const safeTargets=()=>page.locator('.arena').evaluate(board=>{const dangers=[...board.querySelectorAll('.danger')].map(e=>e.getBoundingClientRect());return [...board.querySelectorAll('.target')].map((e,i)=>{const r=e.getBoundingClientRect();return{i,left:e.style.left,top:e.style.top,x:r.x+r.width/2,y:r.y+r.height/2}}).filter(p=>dangers.every(r=>p.x<r.left-9||p.x>r.right+9||p.y<r.top-9||p.y>r.bottom+9))});
 let clicked=0;while(clicked<20){const safe=await safeTargets();if(!safe.length){await new Promise(r=>setTimeout(r,60));continue}await page.touchscreen.tap(safe[0].x,safe[0].y);clicked++;await new Promise(r=>setTimeout(r,60))}
 await page.locator('.fever-active').waitFor();assert.equal(await page.locator('.target').count(),3);assert.equal(await page.locator('.combo-digit').innerText(),'20');
 // Do not click during the complete 10-second fever window.
 const before=await page.locator('.target').evaluateAll(es=>es.map(e=>({left:e.style.left,top:e.style.top})));
 await page.locator('.fever-active').waitFor({state:'detached',timeout:12000});
 assert.equal(await page.locator('.target').count(),3,'expiry must not remove any tile');
 assert.deepEqual(await page.locator('.target').evaluateAll(es=>es.map(e=>({left:e.style.left,top:e.style.top}))),before,'all tile positions survive expiry');
 const score=Number((await page.locator('.score>strong').innerText()).replace(/[^0-9]/g,''));let safe=[];while(!safe.length){safe=await safeTargets();if(!safe.length)await new Promise(r=>setTimeout(r,60))}const choice=safe.find(p=>p.i===2)||safe[safe.length-1];const remaining=before.filter((_,i)=>i!==choice.i);
 await page.touchscreen.tap(choice.x,choice.y);await page.waitForFunction(()=>document.querySelectorAll('.target').length===2);
 assert.deepEqual(await page.locator('.target').evaluateAll(es=>es.map(e=>({left:e.style.left,top:e.style.top}))),remaining,'only the tapped tile retires');
 assert.equal(await page.locator('.combo-digit').innerText(),'21');assert.equal(Number((await page.locator('.score>strong').innerText()).replace(/[^0-9]/g,'')),score+40);assert.deepEqual(errors,[]);
 console.log(`PASS ${engine.name()} actual touch: fever expires with 3 stable tiles; successful hit drains to 2, combo21 and +40 preserved`);
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
