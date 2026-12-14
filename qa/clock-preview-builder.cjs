const fs=require('node:fs'),path=require('node:path');
const root=process.cwd(),out=path.join(root,'clock-preview-output');
fs.mkdirSync(out,{recursive:true});
const now=new Date(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const day=now.toISOString().slice(0,10);
const teams=['۸/۱','۸/۲','۸/۳'].map((name,i)=>({name,rank:i+1,points:30-i*7,budget:'۵ میلیون تومان',captain:'بازیکن نمونه '+(i*2+1),note:'نمونه آزمایشی',players:['بازیکن نمونه '+(i*2+1),'بازیکن نمونه '+(i*2+2)],cups:0}));
const players=teams.flatMap((t,i)=>[0,1].map(j=>({id:'demo-'+i+'-'+j,name:t.players[j],team:t.name,number:i*2+j+1,price:2+j,goals:0,cups:0,position:'بازیکن',nickname:''})));
const sample={league:{meta:{championTarget:100,currentPlayersCount:players.length,activeTeamsCount:teams.length},teams,players,captains:teams.map(t=>({team:t.name,name:t.captain,note:'نمونه'})),gameRules:[],transferRules:[],quickNotes:['اطلاعیه نمونه: تاریخ واقعی خبر باید ثبت شود.'],removedPlayers:[],statuses:[],weeklyFixtures:[],latestTransfers:[],loans:[],transferHistory:[],resultsHistory:[],schedule8Azar:[],draw23Azar:[]},profiles:{},news:[{title:'پایان مهلت عضویت در تیم داوری',date:'2026-12-13',category:'نمونه آزمایشی',text:'مهلت اعلام‌شده: دوشنبه ۲۳ آذر ۱۴۰۵ ساعت ۰۰:۰۰. مهلت اعلام نتایج تا ۱۵:۰۰ است. وضعیت واقعی تأیید باید از مدیریت دریافت شود.'},{title:'نمونه اطلاعیه زمان‌دار',date:day,category:'آزمایشی',text:'این خبر و زمان آن فقط داده آزمایشی است.',starts_at:'2026-12-14T00:00:00+03:30',deadline_at:'2026-12-15T00:00:00+03:30'}],support:[],channels:[],draws:[],publishPlayers:true,publishContacts:false};
const safeJSON=v=>JSON.stringify(v).replace(/</g,'\\u003c');
const safeScript=s=>s.replace(/<\/script/gi,'<\\/script');
const safeStyle=s=>s.replace(/<\/style/gi,'<\\/style');
const assetTypes={'.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.gif':'image/gif'};
function localFile(url,from){try{const u=new URL(url,'https://preview.invalid/'+from);if(u.origin!=='https://preview.invalid')return null;const p=path.resolve(root,decodeURIComponent(u.pathname.slice(1)));return p.startsWith(root+path.sep)&&fs.existsSync(p)&&fs.statSync(p).isFile()?p:null}catch{return null}}
function asset(url,from){if(url.startsWith('data:')||url.startsWith('#'))return url;const p=localFile(url,from),type=p&&assetTypes[path.extname(p).toLowerCase()];return type?'data:'+type+';base64,'+fs.readFileSync(p).toString('base64'):''}
function css(s,from){return s.replace(/@import\s+[^;]+;/g,'').replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/g,(m,q,u)=>{const a=asset(u.trim(),from);return a?'url("'+a+'")':'none'})}
function boot(which){
 const main=which==='index.html';
 return 'const demoData='+safeJSON(sample)+';('+function(main){
  const mem=(()=>{try{return parent.previewMemory||(parent.previewMemory={})}catch{return {}}})();
  const store=mem.store||(mem.store=new Map());const storage={getItem:k=>store.get(String(k))??null,setItem:(k,v)=>store.set(String(k),String(v)),removeItem:k=>store.delete(String(k)),clear:()=>store.clear()};
  for(const k of ['localStorage','sessionStorage'])try{Object.defineProperty(window,k,{value:storage,configurable:true})}catch{}
  window.LEAGUE_EXPERIMENT=true;window.LEAGUE_CONFIG={};if(main)window.LEAGUE_PREVIEW=demoData;
  try{Object.defineProperty(navigator,'serviceWorker',{value:undefined})}catch{}
  const response=data=>({data,error:null});
  const denied=()=>({data:null,error:{code:'42501',message:'Unsupported demo operation'}});
  const letter='درخواست عضویت در تیم داوری — فقط نمونه آزمایشی';
  const user=()=>mem.role?{id:'demo-'+mem.role,email:'demo-'+mem.role+'@example.invalid',app_metadata:{}}:null;
  const profile={id:'demo-0-0',name:'بازیکن نمونه ۱',team:'۸/۱',goals:0,cups:0};
  const events=[];
  const auth={getUser:async()=>response({user:user()}),getSession:async()=>response({session:user()?{user:user()}:null}),onAuthStateChange:fn=>{events.push(fn);return {data:{subscription:{unsubscribe(){}}}}},signInWithPassword:async({email,password})=>{const role=email.startsWith('demo-player@')?'player':email.startsWith('demo-manager@')?'manager':'';if(!role||password!=='DemoOnly1234!')return denied();mem.role=role;return response({user:user(),session:{user:user()}})},signOut:async()=>{mem.role='';for(const fn of events)fn('SIGNED_OUT',null);return response({})}};
  const rpc=(name,p={})=>{const promise=Promise.resolve().then(()=>{
   const {op,args={}}=p,role=mem.role,manager=role==='manager';if(!role)return denied();
   if(name==='league_player_account_v1'&&op==='view')return response({linked:!manager,admin:manager,school_staff:false,captain_team:null,profile:manager?null:profile,requests:[],contracts:[],fixtures:[],teams:demoData.league.teams});
   if(name==='league_player_enroll_admin'&&op==='list'&&manager)return response({players:[],requests:[],can_issue:false,can_review:true});
   if(name==='league_assistant_identity_v1')return response({label:manager?'مدیر نمونه':'بازیکن نمونه',role:manager?'مدیر':'بازیکن'});
   if(name==='league_assistant_snapshot_v1')return response({authorized:true,state:demoData,team:manager?'':'۸/۱',revision:1,ai_enabled:true,learning_reviewer:false,approved_phrases:[]});
   if(name==='league_referee_appeal_v1'&&op==='mine')return response({cards:[],fixtures:[],items:[]});
   if(name==='league_referee_application_v1'){
    const a=mem.application||{status:'none'};
    if(op==='mine')return response({...a,eligible:!manager,referee:a.status==='approved',registered:a.status==='approved'});
    if(op==='list'&&manager)return response({items:a.status==='none'?[]:[{...a,id:'demo-application',name:profile.name,team:profile.team,self:false,can_approve:true}]});
    if(op==='preview'&&!manager)return response({letter});
    if(op==='apply'&&!manager&&args.consent&&args.confirmed_letter===letter&&['none','withdrawn','rejected'].includes(a.status)){mem.application={status:'pending',letter};return response({ok:true})}
    if(op==='withdraw'&&!manager&&a.status==='pending'){mem.application={...a,status:'withdrawn'};return response({ok:true})}
    if(op==='approve'&&manager&&a.status==='pending'&&args.id==='demo-application'&&args.consent){mem.application={...a,status:'approved'};return response({ok:true})}
    if(op==='reject'&&manager&&a.status==='pending'){mem.application={...a,status:'rejected',decision:'رد آزمایشی'};return response({ok:true})}
    if(op==='revoke'&&manager&&a.status==='approved'){mem.application={...a,status:'revoked'};return response({ok:true})}
   }
   if(name==='league_player_account_v1'&&op==='preview'&&!manager)return response({letter:'نامه نمونه — ثبت آزمایشی'});
   if(name==='league_player_account_v1'&&op==='submit'&&!manager)return response({ok:true});
   return denied();
  });promise.abortSignal=()=>promise;return promise};
  window.supabase=main?undefined:{createClient:()=>({auth,rpc})};
  // Every network request is blocked. The clock uses simulated HTTP Date for this offline package only.
  window.fetch=async(input,opts={})=>{const u=String(input);if(opts.method==='HEAD'&&u.includes('_league_clock'))return new Response(null,{status:200,headers:{date:new Date().toUTCString(),age:'0'}});throw Error('شبکه در پیش‌نمایش غیرفعال است')};
  window.XMLHttpRequest=class{open(){throw Error('offline preview')}};window.WebSocket=class{constructor(){throw Error('offline preview')}};window.EventSource=window.WebSocket;window.open=()=>null;
  document.addEventListener('submit',e=>e.preventDefault(),true);
  document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;const h=a.getAttribute('href');if(h.startsWith('#'))return;e.preventDefault();e.stopImmediatePropagation();if(/^\/(?:account|assistant|archive-1405)\/|^\/(?:#|$)/.test(h))parent.postMessage({kind:'preview-route',href:h},'*')},true);
  window.addEventListener('message',e=>{if(e.source!==parent)return;if(e.data?.kind==='preview-theme'){document.documentElement.dataset.theme=e.data.value}});
 }.toString()+')('+main+');';
}
function documentFor(from){
 let s=fs.readFileSync(path.join(root,from),'utf8');
 s=s.replace(/<meta\b[^>]*http-equiv\s*=\s*['"]Content-Security-Policy['"][^>]*>/gi,'').replace(/<base\b[^>]*>/gi,'');
 s=s.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(m,attrs,body)=>{
  const src=attrs.match(/\bsrc\s*=\s*['"]([^'"]+)['"]/i);if(src){const p=localFile(src[1],from);if(!p)return '';body=fs.readFileSync(p,'utf8');if(p.endsWith('league-clock.js'))body=body.replace("root.location.origin","'https://preview.invalid'").replace("همگام با سرور","زمان شبیه‌سازی‌شده؛ آفلاین").replace("آخرین همگام‌سازی سرور","زمان شبیه‌سازی‌شده؛ آفلاین");}
  if(body.includes('window.LEAGUE_CONFIG='))body=body.replace(/window\.LEAGUE_CONFIG\s*=\s*\{[^}]*\}/g,'window.LEAGUE_CONFIG={}');
  body=body.replace(/https:\/\/[a-z0-9]+\.supabase\.co/gi,'https://preview.invalid').replace(/sb_publishable_[A-Za-z0-9_-]+/g,'demo-only');
  return '<script>'+safeScript(body)+'</script>';
 });
 s=s.replace(/<link\b[^>]*>/gi,m=>{if(!/rel\s*=\s*['"]stylesheet['"]/i.test(m))return '';const h=m.match(/href\s*=\s*['"]([^'"]+)['"]/i),p=h&&localFile(h[1],from);return p?'<style>'+safeStyle(css(fs.readFileSync(p,'utf8'),path.relative(root,p)))+'</style>':''});
 s=s.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi,(m,a,b)=>'<style'+a+'>'+safeStyle(css(b,from))+'</style>');
 s=s.replace(/(<(?:img|source)\b[^>]*?\bsrc\s*=\s*['"])([^'"]+)(['"])/gi,(m,a,u,b)=>a+asset(u,from)+b).replace(/\s+srcset\s*=\s*['"][^'"]*['"]/gi,'');
 const csp='<meta http-equiv="Content-Security-Policy" content="default-src \\'none\\'; script-src \\'unsafe-inline\\'; style-src \\'unsafe-inline\\'; img-src data:; font-src data:; connect-src \\'none\\'; form-action \\'none\\'; base-uri \\'none\\'; object-src \\'none\\'; worker-src \\'none\\'">';
 s=s.replace(/<head\b[^>]*>/i,m=>m+csp+'<script>'+safeScript(boot(from))+'</script>');
 return s;
}
const docs={};for(const from of ['index.html','account/index.html','assistant/index.html','archive-1405/index.html'])docs[from]=documentFor(from);
function wrapper(mobile){
 const pageWidth=mobile?390:1440;
 return '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>لیگ فوتبال | پیش‌نمایش زمان آزمایشی</title><style>*{box-sizing:border-box}body{margin:0;font:14px Tahoma,sans-serif;background:#101b2c;color:#fff}header{padding:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}header strong{flex-basis:100%}button{font:inherit;background:#253e5b;color:white;border:1px solid #7294b9;border-radius:8px;padding:8px;cursor:pointer}p{margin:4px 10px 8px;line-height:1.6}#viewport{margin:auto;max-width:'+pageWidth+'px;width:100%;height:calc(100dvh - 135px);min-height:480px}iframe{display:block;width:100%;height:100%;border:0;background:#f6f7fa}</style><header><strong>نسخه آزمایشی '+(mobile?'موبایل':'لپ‌تاپ')+' · آخرین کد شاخه زمان‌بندی</strong><button data-page="index.html">خانه</button><button data-page="account/index.html">حساب‌ها</button><button data-page="assistant/index.html">دستیار</button><button data-page="archive-1405/index.html">آرشیو</button><button id="theme">شب / روز</button></header><p>اطلاعات ساختگی؛ هیچ ارتباط یا ثبت واقعی وجود ندارد. ساعت این بسته شبیه‌سازی است. ورود نمونه: demo-player یا demo-manager، رمز DemoOnly1234! (رمز واقعی وارد نکنید.)</p><div id="viewport"><iframe id="site" sandbox="allow-scripts allow-same-origin" title="پیش‌نمایش آزمایشی"></iframe></div><script>window.previewMemory={};const pages='+safeJSON(docs)+';let dark=false,current="index.html";const frame=document.getElementById("site");function openPage(p,h=""){if(!pages[p])return;current=p;let doc=pages[p];if(h)doc=doc.replace("</head>","<script>location.hash="+JSON.stringify(h)+";<\\/script></head>");frame.srcdoc=doc}document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>openPage(b.dataset.page));document.getElementById("theme").onclick=()=>{dark=!dark;frame.contentWindow.postMessage({kind:"preview-theme",value:dark?"dark":"light"},"*")};window.addEventListener("message",e=>{if(e.source!==frame.contentWindow||e.data?.kind!=="preview-route")return;const u=new URL(e.data.href,"https://preview.invalid/");let p=u.pathname.replace(/^\\//,"");if(!p||p.endsWith("/"))p+="index.html";openPage(p,u.hash)});openPage(current);</script></html>';
}
for(const mode of ['mobile','laptop'])fs.writeFileSync(path.join(out,'league-clock-'+mode+'.html'),wrapper(mode==='mobile'));
fs.writeFileSync(path.join(out,'README.txt'),'Open the HTML file in a normal browser. No internet is required. This is the current experimental site source with synthetic league data and a mock account service. Real credentials must not be used. The clock is simulated from the device, not verified server time. Production authorization, contracts, transfers, and writes are NOT tested by this offline mock.\\n');
console.log('Exported two offline isolated previews from current source.');
