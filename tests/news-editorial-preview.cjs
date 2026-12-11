const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=process.cwd(),origin='https://league-football.github.io';
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
const allowed=new Set(['get_league','league_market_view','league_notices','league_sport_records','league_seasons_list','league_season_view','league_polls_view','league_gallery_view','league_contracts_view','league_value_history']);
const route=async r=>{const req=r.request(),u=new URL(req.url());if(u.origin===origin){let f=path.resolve(root,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort();return r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'})}if(req.method()==='POST'&&u.hostname.endsWith('.supabase.co')&&allowed.has(u.pathname.split('/').pop()))return r.continue();if(['GET','HEAD','OPTIONS'].includes(req.method()))return r.continue();return r.abort()};

const routes=['news'];
const escapeHTML=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const localFile=u=>{try{const p=new URL(u,origin);if(p.origin!==origin)return null;const f=path.resolve(root,p.pathname.slice(1));return f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile()?f:null}catch{return null}};
const inlineAsset=u=>{if(u.startsWith('data:')||u.startsWith('#'))return u;const f=localFile(u);if(!f||!/\.(png|webp|svg|jpe?g|woff2?)$/i.test(f))return '';return 'data:'+(mime[path.extname(f)]||'application/octet-stream')+';base64,'+fs.readFileSync(f).toString('base64')};
const cssAssets=s=>s.replace(/url\((["']?)([^)'"]+)\1\)/g,(m,q,u)=>{if(u.startsWith('data:')||u.startsWith('#'))return m;const a=inlineAsset(u);return a?'url("'+a+'")':'none'});
const bodyAssets=s=>s.replace(/\b(src|poster)=(["'])(.*?)\2/gi,(m,k,q,u)=>{const a=inlineAsset(u);return a?k+'='+q+escapeHTML(a)+q:''}).replace(/\bsrcset=(["']).*?\1/gi,'').replace(/<link\b[^>]*>/gi,'');
const navCode=String.raw`
function show(h){h=(h||'dashboard').replace(/^#/,'');if(!snapshots[h])h=h.split('/')[0];if(!snapshots[h])return;document.body.innerHTML=snapshots[h];document.documentElement.dataset.theme=theme;window.scrollTo(0,0);current=h}
let current='news',theme=INITIAL_THEME;
document.addEventListener('submit',e=>e.preventDefault(),true);
document.addEventListener('click',e=>{let a=e.target.closest('a,button,[data-page],[data-page-link]');if(!a)return;let h=a.dataset.pageLink||a.dataset.page||a.dataset.lnDestination||a.getAttribute('href')||'';if(a.hasAttribute('data-ref-news-scroll')){e.preventDefault();document.getElementById('referee-recruitment-news')?.scrollIntoView();return}if(a.id==='noticeBell')h='notices';if(a.id==='appSettingsShortcut')h='settings';if(a.id==='moreBtn'){e.preventDefault();document.querySelector('#moreMenu')?.classList.toggle('open');return}if(a.matches('a,button'))e.preventDefault();h=h.replace(/^#/,'');if(snapshots[h]){show(h);return}if(snapshots[h.split('/')[0]]){show(h.split('/')[0]);return}},true);
document.addEventListener('change',e=>{if(/theme/i.test(e.target.id||'')){let v=e.target.value;if(v==='light'||v==='dark'){theme=v;document.documentElement.dataset.theme=v}}},true);
window.addEventListener('message',e=>{if(e.data==='preview-dark'||e.data==='preview-light'){theme=e.data.slice(8);document.documentElement.dataset.theme=theme}});
show('news');
`;
(async()=>{fs.mkdirSync('visual-preview-output',{recursive:true});const browser=await chromium.launch();try{
for(const width of [1440,390,320,768]){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',route);
 await p.goto(origin+'/#dashboard');await p.waitForFunction(()=>window.LeagueNext&&document.querySelector('#dashboardStandings .pro-race-card'),{},{timeout:45000});
 await p.evaluate(()=>location.hash='news');
 await p.locator('#newsList .match-pause-poster').waitFor({timeout:45000});
 assert.equal(await p.locator('#newsList #referee-recruitment-news').count(),1);
 assert.equal(await p.locator('#newsList article').first().locator('.match-pause-poster').count(),1);
 assert.equal(await p.locator('#newsList article').nth(1).getAttribute('id'),'referee-recruitment-news');
 assert.equal(await p.locator('.news-ref-entry').getAttribute('href'),'/account/#referee');
 assert.ok((await p.locator('#newsList article').first().innerText()).includes('۲۱ تا ۲۳ آذر'));
 assert.ok(!(await p.locator('#newsList article').first().innerText()).includes('تا اطلاع ثانوی'));
 const dimensions=await p.locator('.news-ref-pin').boundingBox();assert.ok(dimensions.height<=65,'pin too tall');
 assert.ok(await p.locator('.news-ref-pin').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'pin overflow');
 assert.ok(await p.locator('.match-pause-poster').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'poster overflow');
 await p.locator('[data-ref-news-scroll]').click();await p.waitForTimeout(300);
 assert.ok(await p.locator('#referee-recruitment-news').isVisible());
 for(const theme of ['light','dark']){await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);assert.ok(await p.locator('.match-pause-poster').isVisible());}
 await p.evaluate(()=>scrollTo(0,0));
 const snapshots={};const exportMode=width===390||width===1440;
 for(const hash of routes){
  await p.evaluate(h=>location.hash=h,hash);await p.waitForTimeout(140);
  if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+3))console.log('Existing page overflow check',width,hash);
  if(!exportMode)continue;
  const body=await p.evaluate(()=>{
   const copy=document.body.cloneNode(true);
   copy.querySelectorAll('.page:not(.active)').forEach(e=>e.remove());
   copy.querySelectorAll('script,iframe,object,embed,video,audio,source').forEach(e=>e.remove());
   // All previews are anonymous and read-only; replace player names, contact details, and real gallery photos.
   const people=typeof league!=='undefined'&&Array.isArray(league.players)?league.players.map(p=>String(p.name||'').trim()).filter(Boolean):[];
   const names=[...new Set(people)].sort((a,b)=>b.length-a.length);
   const substitute=s=>{for(let i=0;i<names.length;i++)s=s.split(names[i]).join('بازیکن نمونه '+(i+1));return s.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'ایمیل نمونه').replace(/(?:\+98|0098|0)?9[0-9۰-۹]{9}/g,'شماره نمونه')};
   const walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT);while(walker.nextNode()){const n=walker.currentNode;if(n.parentElement?.matches('style'))continue;n.nodeValue=substitute(n.nodeValue);}
   copy.querySelectorAll('*').forEach(e=>{for(const a of [...e.attributes]){if(/^on/i.test(a.name)||a.name==='srcdoc'||a.name==='formaction'||a.name==='action')e.removeAttribute(a.name);else if(['title','alt','aria-label','value'].includes(a.name))e.setAttribute(a.name,substitute(a.value));}if(e.matches('input,textarea')){e.removeAttribute('value');if(e.tagName==='TEXTAREA')e.textContent='';}if(e.matches('img')&&e.closest('#galleryPage'))e.remove();});
   return copy.innerHTML;
  });
  snapshots[hash]=bodyAssets(body);
 }
 if(exportMode){
  await p.evaluate(()=>location.hash='news');await p.waitForTimeout(200);
  const styles=await p.evaluate(()=>[...document.head.querySelectorAll('style,link[rel="stylesheet"]')].map(e=>e.tagName==='STYLE'?{css:e.textContent}:{href:e.getAttribute('href')}));
  let css=styles.map(s=>s.css??(localFile(s.href||'')?fs.readFileSync(localFile(s.href),'utf8'):'')).join('\n');css=cssAssets(css).replace(/<\/style/gi,'<\\/style');
  const attrs=await p.evaluate(()=>({theme:document.documentElement.dataset.theme||'dark',next:document.documentElement.dataset.leagueNext||'main',bodyClass:document.body.className}));
  const data=JSON.stringify(snapshots).replace(/</g,'\\u003c');
  const inner='<!doctype html><html lang="fa" dir="rtl" data-league-next="'+escapeHTML(attrs.next)+'" data-theme="'+escapeHTML(attrs.theme)+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; font-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'"><style>'+css+'</style></head><body class="'+escapeHTML(attrs.bodyClass)+'"><script>const snapshots='+data+';const INITIAL_THEME='+JSON.stringify(attrs.theme)+';'+navCode+'</script></body></html>';
  const type=width===390?'mobile':'desktop';
  const outer='<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>پیش‌نمایش '+(type==='mobile'?'موبایل':'لپ‌تاپ')+' | لیگ</title><style>body{margin:0;background:#0b1220;color:#e8f1ff;font:13px Tahoma,sans-serif}header{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 14px}button{font:inherit;color:inherit;background:#253750;border:1px solid #536781;border-radius:8px;padding:7px 10px}main{overflow:auto;direction:ltr}iframe{display:block;width:'+width+'px;height:calc(100dvh - 60px);min-height:320px;border:0;margin:auto}</style><header><strong>پیش‌نمایش '+(type==='mobile'?'موبایل':'لپ‌تاپ')+' · فقط ظاهر · داده‌های عمومی با نام‌های نمونه</strong><button onclick="document.querySelector(\'iframe\').contentWindow.postMessage(\'preview-light\',\'*\')">روشن</button><button onclick="document.querySelector(\'iframe\').contentWindow.postMessage(\'preview-dark\',\'*\')">تاریک</button></header><main><iframe sandbox="allow-scripts" srcdoc="'+escapeHTML(inner)+'" title="پیش‌نمایش لیگ"></iframe></main></html>';
  fs.writeFileSync('visual-preview-output/league-'+type+'.html',outer);
  fs.writeFileSync('visual-preview-output/'+type+'-layout-check.json',JSON.stringify({width,newsChecksPassed:true,routes},null,2));
  // Check real offline interactive output independently.
  const pc=await browser.newContext({viewport:{width,height:900}}),pp=await pc.newPage();await pp.goto('file://'+path.resolve('visual-preview-output/league-'+type+'.html'));const frame=pp.frameLocator('iframe');await frame.locator('#newsPage.active').waitFor({timeout:15000});await frame.locator('[data-ref-news-scroll]').click();assert.ok(await frame.locator('#referee-recruitment-news').isVisible());await pc.close();
 }
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS news layout, order and navigation',width)
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
