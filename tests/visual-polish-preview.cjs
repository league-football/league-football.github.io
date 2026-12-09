const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=process.cwd(),origin='https://league-football.github.io';
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
const allowed=new Set(['get_league','league_market_view','league_notices','league_sport_records','league_seasons_list','league_season_view','league_polls_view','league_gallery_view','league_contracts_view','league_value_history']);
const route=async r=>{const req=r.request(),u=new URL(req.url());if(u.origin===origin){let f=path.resolve(root,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort();return r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'})}if(req.method()==='POST'&&u.hostname.endsWith('.supabase.co')&&allowed.has(u.pathname.split('/').pop()))return r.continue();if(['GET','HEAD','OPTIONS'].includes(req.method()))return r.continue();return r.abort()};
(async()=>{fs.mkdirSync('visual-preview-output',{recursive:true});const browser=await chromium.launch();try{
for(const width of [1440,390,320,768]){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',route);await p.goto(origin+'/#dashboard');await p.waitForFunction(()=>window.LeagueNext&&document.querySelector('#dashboardStandings .pro-race-card'),{},{timeout:45000});
 const measure=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#dashboardPage .card,#dashboardHero,#dashboardHeroMain,#statsGrid,#dashboardPage .ln-quick,#dashboardPage .ln-quick a')].filter(e=>e.getBoundingClientRect().width).map((e,i)=>{let r=e.getBoundingClientRect();return [i+':'+e.id,[r.x,r.y,r.width,r.height]]})));
 const before=await measure();await p.evaluate(()=>document.querySelector('link[href*="league-visual-polish"]').disabled=true);const original=await measure();assert.deepEqual(before,original,'geometry changed '+width);await p.evaluate(()=>document.querySelector('link[href*="league-visual-polish"]').disabled=false);
 const routes=['dashboard','table','matches','matches/results','matches/archive','teams','players','players/scorers','market','transfers','contracts','analytics','rules','news','draw','notices','seasons','gallery','polls','support','settings'];
 for(const hash of routes){await p.evaluate(h=>location.hash=h,hash);await p.waitForTimeout(140);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),'overflow '+width+' '+hash);}
 assert.deepEqual(errors,[]);await p.evaluate(()=>location.hash='dashboard');await p.waitForTimeout(300);
 if(width===390||width===1440){
 // Export an offline, read-only snapshot of the exact app, not an independently designed mockup.
 const pages=await p.evaluate(()=>[...document.querySelectorAll('.page[id]')].map(e=>e.id));
 // Render each existing public route in the original app. Do not copy auth credentials or executable production scripts.
 const snapshots={};for(const hash of routes){await p.evaluate(h=>location.hash=h,hash);await p.waitForTimeout(180);snapshots[hash]=await p.evaluate(()=>{let e=document.querySelector('.page.active');return e?{id:e.id,html:e.innerHTML}:null});}
 await p.evaluate(()=>location.hash='dashboard');await p.waitForTimeout(200);
 const snapshot=await p.evaluate(()=>document.documentElement.outerHTML);
 const embed=(s)=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,m=>{if(!/rel=["']stylesheet["']/i.test(m))return '';const href=m.match(/href=["']([^"']+)/i)?.[1];if(!href||href.startsWith('http'))return '';let f=path.resolve(root,href.split('?')[0].replace(/^\//,''));return fs.existsSync(f)?'<style>'+fs.readFileSync(f,'utf8')+'</style>':''}).replace(/\b(src|href)=(["'])(\/[^"'?#]+)(?:\?[^"']*)?\2/g,(m,k,q,u)=>{let f=path.resolve(root,u.slice(1));return fs.existsSync(f)&&/\.(png|webp|svg)$/.test(f)?k+'='+q+'data:'+mime[path.extname(f)]+';base64,'+fs.readFileSync(f).toString('base64')+q:m}).replace(/url\(['"]?(\/assets\/visual\/[^)'"]+)['"]?\)/g,(m,u)=>{let f=path.resolve(root,u.slice(1));return fs.existsSync(f)?'url("data:image/webp;base64,'+fs.readFileSync(f).toString('base64')+'")':m});
 const data=JSON.stringify(snapshots).replace(/</g,'\\u003c');let out=embed(snapshot);
 // All preview actions are isolated and read-only; route switching only.
 const offline='<script>const previews='+data+';function openPreviewRoute(h){h=(h||"dashboard").replace(/^#/,"");const s=previews[h]||previews[h.split("/")[0]];if(!s)return;document.querySelectorAll(".page").forEach(e=>e.classList.remove("active"));const page=document.getElementById(s.id);if(!page)return;page.innerHTML=s.html;page.classList.add("active");scrollTo(0,0)}document.addEventListener("submit",e=>e.preventDefault(),true);document.addEventListener("click",e=>{let a=e.target.closest("[data-page-link],[data-page],a,button");if(!a)return;let h=a.dataset.pageLink||a.dataset.page||a.getAttribute("href");if(h&&previews[h.replace(/^#/,"")]){e.preventDefault();location.hash=h.replace(/^#/,"");openPreviewRoute(h)}else if(a.matches("a,button")){e.preventDefault()}},true);window.addEventListener("hashchange",()=>openPreviewRoute(location.hash));openPreviewRoute("dashboard");</script>';
 // Do not export server responses or real private data; only screenshots and the source bundle are used for distributed previews.
 // Save offline source bundle separately; it uses the public UI and never includes browser storage.
 await p.screenshot({path:'visual-preview-output/'+(width===390?'mobile':'desktop')+'.png',fullPage:true});
 fs.writeFileSync('visual-preview-output/'+(width===390?'mobile':'desktop')+'-layout-check.json',JSON.stringify({width,geometryUnchanged:true,routes},null,2));
 }
 await ctx.close();console.log('PASS geometry and public routes',width)
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
