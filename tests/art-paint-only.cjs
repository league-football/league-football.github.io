const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=process.cwd(),origin='https://league-football.github.io';
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
const allowed=new Set(['get_league','league_market_view','league_notices','league_sport_records','league_seasons_list','league_season_view','league_polls_view','league_gallery_view','league_contracts_view','league_value_history']);
const route=async r=>{const req=r.request(),u=new URL(req.url());if(u.origin===origin){let f=path.resolve(root,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort();return r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'})}if(req.method()==='POST'&&u.hostname.endsWith('.supabase.co')&&allowed.has(u.pathname.split('/').pop()))return r.continue();if(['GET','HEAD','OPTIONS'].includes(req.method()))return r.continue();return r.abort()};


(async()=>{const browser=await pwBrowser();try{
for(const width of [320,390,768,1440]){
const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',route);await p.goto(origin+'/#dashboard');await p.waitForFunction(()=>window.LeagueNext&&document.querySelector('#dashboardStandings .pro-race-card'),{},{timeout:45000});
assert.equal(await p.evaluate(async()=>{for(const n of ['stadium','ball','trophy','transfer','tactics','shield']){const i=new Image();i.src='/assets/art/'+n+'.webp';await i.decode();if(!i.naturalWidth)return false}return true}),true);
for(const theme of ['dark','light']){
await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
for(const hash of ['dashboard','competitionCenter','squadCenter','transferCenter','statisticsCenter','mediaCenter','officialCenter','accountCenter','table','matches','matches/results','players','teams','market','transfers','contracts','analytics','rules','news','draw','notices','seasons','gallery','polls','support','settings','review','admin','operations','activity']){
 await p.evaluate(h=>location.hash=h,hash);await p.waitForTimeout(100);
 await p.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--art-size').trim().length>0,{},{timeout:8000});
 const result=await p.evaluate(()=>{const l=document.querySelector('link[href*="league-art.css"]'),measure=()=>[...document.querySelectorAll('.page.active :is(.card,.section-title,.ln-card,.ln-hub-head,button),.page.active,#dashboardPage .ln-quick a,.topbar,.sidebar-card')].filter(e=>e.getBoundingClientRect().width>0).map(e=>{let r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});const art=getComputedStyle(document.documentElement).getPropertyValue('--art-size').trim(),a=measure();l.disabled=true;const b=measure();l.disabled=false;return {same:JSON.stringify(a)===JSON.stringify(b),art,overflow:document.documentElement.scrollWidth-innerWidth}});
 assert.ok(result.same,'geometry changed '+width+' '+theme+' '+hash);assert.equal(result.art,width<=767?'42px auto':'76px auto');
}
}
assert.deepEqual(errors,[]);await ctx.close();console.log('PASS geometry, two themes, image decoding',width)
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
async function pwBrowser(){return chromium.launch()}
