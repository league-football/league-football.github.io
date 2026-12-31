const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const read=p=>fs.readFileSync(p,'utf8');
const origin='https://league-football.github.io';
const key='news:12345678-1234-1234-1234-123456789abc',call='call:'+'a'.repeat(32);
const rows=[key,call].map(news_key=>({news_key,pinned_at:new Date().toISOString(),expires_at:null}));
const rgb=s=>s.match(/\d+/g).slice(0,3).map(Number),lum=s=>rgb(s).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try{for(const width of [320,390,1440]){
const ctx=await b.newContext({viewport:{width,height:900},serviceWorkers:'block',colorScheme:'light'}),p=await ctx.newPage();
await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===origin){
if(u.pathname==='/account/')return r.fulfill({body:read('account/index.html'),contentType:'text/html'});
if(u.pathname==='/account/style.css')return r.fulfill({body:read('account/style.css'),contentType:'text/css'});
if(u.pathname==='/news-pins.css')return r.fulfill({body:read('news-pins.css'),contentType:'text/css'});
if(['/news-pins.js','/league-theme.js'].includes(u.pathname))return r.fulfill({body:read(u.pathname.slice(1)),contentType:'application/javascript'});
return r.fulfill({status:200,body:''});
}if(u.hostname.endsWith('.supabase.co')){const rpc=u.pathname.split('/').pop(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'};
if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
const data=rpc==='league_news_pins_feed_v1'?{server_now:new Date().toISOString(),items:rows,revision:1}:rpc==='get_league'?{state:{news:[{news_id:key,title:'تعطیلی مسابقات لیگ فوتبال',date:'۱۴۰۵/۱۰/۸'}]}}:rpc==='league_calls_feed'?[{news_key:call,title:'فراخوان مجدد عضویت در تیم داوران',body:'متن نمونه'}]:null;
return data===null?r.abort():r.fulfill({json:data,headers})}return r.abort()});
await p.goto(origin+'/account/');const pins=p.locator('[data-public-pin-host] .league-pinned-link');await pins.first().waitFor();assert.equal(await pins.count(),2);
for(const theme of ['light','dark','light']){
await p.evaluate(t=>window.LeagueTheme.set(t),theme);
const result=await pins.evaluateAll(els=>els.map(el=>({bg:getComputedStyle(el).backgroundColor,text:getComputedStyle(el.querySelector('strong')).color,h:el.getBoundingClientRect().height,w:el.getBoundingClientRect().width,overflow:el.scrollWidth-el.clientWidth})));
for(const x of result){const l1=lum(x.bg),l2=lum(x.text);assert.ok((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)>=4.5,JSON.stringify(x));assert.ok(theme==='light'?l1>.6:l1<.15,JSON.stringify(x));assert.ok(x.h<=60&&x.w<=width&&x.overflow<=2,JSON.stringify(x))}
assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
}
await p.evaluate(()=>window.LeagueTheme.set('system'));await p.emulateMedia({colorScheme:'dark'});await p.waitForFunction(()=>document.documentElement.dataset.theme==='dark');await p.emulateMedia({colorScheme:'light'});await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');
await ctx.close();console.log('PASS real account HTML: two compact readable pins, contrast, immediate explicit/system theme switch, width',width);
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
