const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8784',root=process.env.CAPTAIN_PREVIEW_DIR||path.resolve('qa-preview/league-preview-mobile');
const server=spawn('python3',['-m','http.server','8784','--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});let browser;
(async()=>{for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
for(const width of [320,390,1440])for(const theme of ['dark','light']){
const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await context.newPage(),outbound=[];await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
await p.goto(origin+'/?demoRole=public&demoTeams=4&demoNormalized=1#dashboard');await p.locator('#captainsList .captain-card').first().waitFor({timeout:15000});
await p.evaluate(theme=>{document.documentElement.dataset.theme=theme},theme);
const m=await p.locator('#captainsList').evaluate(e=>{const rect=n=>{const b=n.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right}};return {cols:getComputedStyle(e).gridTemplateColumns,cards:[...e.querySelectorAll('.captain-card')].map(c=>({box:rect(c),name:c.querySelector('.captain-name').textContent,tag:c.querySelector('.tag').textContent,meta:getComputedStyle(c.querySelector('.meta')).display,pseudo:getComputedStyle(c,'::after').content,overflow:c.scrollWidth>c.clientWidth+1})),list:rect(e)};});
assert.equal(m.cards.length,4);assert.equal(m.cols.trim().split(/\s+/).length,2);assert.equal(m.cards[0].box.y,m.cards[1].box.y);assert.equal(m.cards[2].box.y,m.cards[3].box.y);assert.ok(m.cards[0].box.y<m.cards[2].box.y);assert.ok(m.cards.every(c=>c.name.trim()&&c.tag.trim()&&c.meta==='none'&&c.pseudo==='none'&&!c.overflow&&c.box.right<=m.list.right+1&&c.box.x>=m.list.x-1&&c.box.h<=72));assert.deepEqual(outbound,[]);
await context.close();console.log('PASS compact captain grid',width,theme);
}})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.kill()});
