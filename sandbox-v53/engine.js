/* V53 sandbox: local simulation only. */
function makeSandbox(snapshot){
 const clone=x=>JSON.parse(JSON.stringify(x)), cap='۸/۱', d=clone(snapshot), st=d.league.state;
 const c={...d.contracts,admin:false,can_approve:false,one_step:false,captain:cap,offers:[]};
 const m={...d.market,admin:false,captain_team:cap,requests:[],events:[],unread:0};
 const rev={admin:false,captain_team:cap,requests:[]};
 const poll=d.polls?{...d.polls,admin:false,can_vote:true}:null;
 const own=p=>p&&p.team===cap;
 const players=()=>st.league.players.map(p=>({...p,...(st.profiles[p.id]||{}),id:p.id}));
 const player=id=>players().find(p=>p.id===id);
 const fail=msg=>{throw Error(msg)};
 const now=()=>new Date().toISOString();
 let counter=0;const uid=()=> 'sandbox-'+(++counter);
 const isCaptain=p=>p&&st.league.teams.some(t=>t.name===p.team&&[p.name,st.league.players.find(q=>q.id===p.id)?.name].includes(t.captain));
 const target=player('p1'), targetContract=c.history.find(x=>x.player==='p1'&&x.season===c.season&&['active','ending'].includes(x.status));
 if(target&&m.published&&target.team!==cap&&Number.isFinite(Number(target.price))&&Number(target.price)>0){let l=m.listings.find(x=>x.player_id===target.id);if(!l){l={player_id:target.id,seller:target.team,price:Number(target.price),created_at:now(),sandbox_seed:true};m.listings.push(l)}l.sandbox_clause=targetContract?.release_clause??null}
 function captainSale(a){
  const p=player(a.player_id_arg),q=player(a.successor_id_arg),team=st.league.teams.find(t=>t.name===cap);
  if(a.consent_arg!==true||!own(p)||!own(q)||!isCaptain(p)||p.id===q.id||!team||st.league.players.find(x=>x.id===p.id)?.team!==cap||st.league.players.find(x=>x.id===q.id)?.team!==cap)fail('فقط جانشین دیگری از همان تیم مجاز است.');
  if(m.listings.some(l=>[p.id,q.id].includes(l.player_id))||m.requests.some(r=>r.player_id===q.id&&['seller_pending','admin_pending'].includes(r.status))||!q.name||players().some(x=>x.id!==q.id&&x.team===cap&&x.name===q.name)||String(q.contract||'').includes('قرض')||String(p.contract||'').includes('قرض')||(st.league.loans||[]).some(l=>[p.name,q.name].includes(l.player)&&!/(پایان|تمام|بازگشت|لغو|منقضی|خاتمه)/.test(String(l.state||'')))||!Number.isFinite(Number(p.price))||Number(p.price)<=0)fail('پرونده یا لیست فروش نیازمند تعیین تکلیف است.');
  team.captain=q.name;const old=(st.league.captains||[]).find(x=>x.team===cap);if(old){old.name=q.name;old.note='کاپیتان فعلی تیم'}else{st.league.captains=st.league.captains||[];st.league.captains.push({team:cap,name:q.name,note:'کاپیتان فعلی تیم'})}
  st.league.statuses=(st.league.statuses||[]).filter(x=>!(String(x.text||'').trim()==='در لیست فروش'&&(x.player_id===p.id||(!x.player_id&&x.title===p.name))));
  m.listings.push({player_id:p.id,seller:cap,price:Number(p.price),valid:true,created_at:now()});event('listed',p.id);d.league.revision=Number(d.league.revision||0)+1;return marketView()
 }
 const fixtures=st.league.weeklyFixtures||[];
 const ops={admin:false,referee:false,captain_team:cap,fixtures:fixtures.filter(x=>[x.home,x.away].includes(cap)).map(x=>({...x,id:String(x.id??[x.date,x.slot,x.home,x.away].join('|')),can_edit:x.status==='scheduled'})),players:players().filter(own).map(p=>({id:p.id,name:p.name,team:p.team})),referees:[],assignments:[],eligibility:[],attendance:[],lineups:[],reports:[]};
 ops.eligibility=ops.fixtures.flatMap(f=>ops.players.map(p=>({fixture_id:f.id,player_id:p.id,team:cap,eligible:true})));
 function marketView(){m.can_approve_clause=false;m.release_clauses=c.history.filter(x=>x.season===c.season&&['active','ending'].includes(x.status)&&Number.isInteger(Number(x.release_clause))&&Number(x.release_clause)>=1&&Number(x.release_clause)<=12&&!c.closed).map(x=>{const p=player(x.player),seed=m.listings.some(l=>l.player_id===x.player&&l.sandbox_seed);return {player_id:x.player,seller:x.team||p?.team,price:Number(x.release_clause),eligible:!!p&&(x.team==null||x.team===p.team)&&(seed||(!isCaptain(p)&&!String(p.contract||'').includes('قرض')))}});m.managed_listings=m.listings.filter(x=>x.seller===cap).map(x=>({...x,valid:true}));return m}
 function event(e,p,r){m.events.unshift({id:uid(),event:e,player_id:p,actor_role:'captain',actor_team:cap,buyer:r?.buyer,seller:r?.seller,created_at:now()});m.unread++}
 function marketAction(a){
  const p=player(a.player_id_arg),r=m.requests.find(x=>x.id===a.request_id_arg),l=m.listings.find(x=>x.player_id===a.player_id_arg);
  if(a.action==='activate_clause'){const clause=marketView().release_clauses.find(x=>x.player_id===p?.id);if(!p||own(p)||!clause||!clause.eligible||m.requests.some(x=>x.player_id===p.id&&['seller_pending','admin_pending'].includes(x.status)))fail('درخواست بند فسخ معتبر نیست.');const num=v=>Number(String(v??'').trim().replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace('٫','.').split(/\s+/)[0]);const funds=num(st.league.teams.find(t=>t.name===cap)?.budget);if(!Number.isFinite(funds)||funds<clause.price)fail('بودجه مجازی تیم کافی نیست.');const rr={id:uid(),kind:'release_clause',player_id:p.id,player_name:p.name,buyer:cap,seller:p.team,price:clause.price,status:'admin_pending',valid:true,funds_ok:true,created_at:now(),updated_at:now()};m.requests.push(rr);event('clause_requested',p.id,rr)}
  else if(a.action==='list'){if(isCaptain(p))fail('ابتدا کاپیتان بعدی را انتخاب کنید.');if(!own(p)||l||!Number.isFinite(Number(p.price))||Number(p.price)<=0)fail('فقط بازیکن تیم خود با قیمت معتبر قابل ثبت است.');m.listings.push({player_id:p.id,seller:cap,price:Number(p.price),valid:true,created_at:now()});event('listed',p.id)}
  else if(a.action==='unlist'){if(!l||l.seller!==cap)fail('دسترسی مجاز نیست.');m.listings=m.listings.filter(x=>x!==l);m.requests.filter(x=>x.player_id===l.player_id&&x.kind!=='release_clause'&&['seller_pending','admin_pending'].includes(x.status)).forEach(x=>x.status='cancelled');event('unlisted',l.player_id)}
  else if(a.action==='inquire'){if(!l||l.seller===cap||!p||m.requests.some(x=>x.player_id===p.id&&['seller_pending','admin_pending'].includes(x.status)))fail('استعلام معتبر نیست.');const rr={id:uid(),player_id:p.id,player_name:p.name,buyer:cap,seller:l.seller,price:l.price,status:'seller_pending',valid:true,funds_ok:true,created_at:now(),updated_at:now()};m.requests.push(rr);event('inquired',p.id,rr)}
  else if(a.action==='cancel'){if(!r||r.buyer!==cap||!['seller_pending','admin_pending'].includes(r.status))fail('دسترسی مجاز نیست.');r.status='cancelled';r.updated_at=now();event('cancelled',r.player_id,r)}
  else if(['accept','reject'].includes(a.action)){if(!r||r.seller!==cap||r.status!=='seller_pending')fail('دسترسی مجاز نیست.');r.status=a.action==='accept'?'admin_pending':'rejected';r.updated_at=now()}
  else if(a.action==='read')m.unread=0;
  else fail('تأیید مدیر در دسترس کاپیتان نیست.');
  return marketView()
 }
 function contractAction(a){
  const x=a.payload||{},p=player(x.player),o=c.offers.find(v=>v.id===x.offer);
  if(a.action==='cancel'){if(!o||o.team!==cap)fail('دسترسی مجاز نیست.');c.offers=c.offers.filter(v=>v!==o);return {ok:true}}
  if(!['offer','offer_clause'].includes(a.action))fail('فقط مدیر اول مجاز به تأیید نهایی است.');
  if(c.closed||!own(p))fail('فصل بسته است یا بازیکن متعلق به تیم شما نیست.');
  if(c.offers.some(v=>v.player===p.id))fail('پیشنهاد در انتظار وجود دارد.');
  const active=c.history.find(v=>v.player===p.id&&v.season===c.season&&['active','ending'].includes(v.status));
  const amount=x.release_clause==null?null:String(x.release_clause);
  if(amount!==null&&!/^([1-9]|1[012])$/.test(amount))fail('بند فسخ فقط ۱ تا ۱۲ میلیون صحیح است.');
  const clause=a.action==='offer_clause';
  if(clause&&(!active||!Object.hasOwn(x,'release_clause')||Number(active.release_clause)===Number(amount)))fail('تغییر بند فسخ معتبر نیست.');
  if(!clause&&(!c.durations.includes(x.duration)||active?.duration==='season'))fail('مدت قرارداد مجاز نیست.');
  const id=uid();c.offers.push({id,player:p.id,team:cap,duration:clause?active.duration:x.duration,release_clause:amount===null?null:Number(amount),kind:clause?'clause':'contract',base:active?.id||null,created:c.today});return {ok:true,id}
 }
 function opsAction(a){const x=a.payload||{},f=ops.fixtures.find(v=>v.id===x.fixture_id);if(!f||!f.can_edit)fail('مسابقه قابل ویرایش نیست.');
  if(a.action==='attendance'){if(!own(player(x.player_id))||!['present','absent','unknown'].includes(x.status))fail('درخواست نامعتبر');ops.attendance=ops.attendance.filter(v=>!(v.fixture_id===f.id&&v.player_id===x.player_id));ops.attendance.push({fixture_id:f.id,player_id:x.player_id,team:cap,status:x.status})}
  else if(a.action==='lineup'){if(!Array.isArray(x.players)||x.players.some(v=>!own(player(v.id))||ops.attendance.some(z=>z.fixture_id===f.id&&z.player_id===v.id&&z.status==='absent')))fail('ترکیب معتبر نیست.');ops.lineups=ops.lineups.filter(v=>v.fixture_id!==f.id);ops.lineups.push({fixture_id:f.id,team:cap,players:clone(x.players)})}
  else fail('دسترسی مجاز نیست.');return ops
 }
 function run(name,a={}){
  switch(name){
   case 'get_league':return d.league;
   case 'league_market_view':return marketView();
   case 'league_market_action':return marketAction(a);
   case 'league_captain_sale':return captainSale(a);
   case 'league_contracts_view':return c;
   case 'league_contracts_action':return contractAction(a);
   case 'league_ops_role':return {admin:false,referee:false,captain_team:cap};
   case 'league_ops_view':return ops;
   case 'league_ops_action':return opsAction(a);
   case 'league_review_view':return rev;
   case 'league_review_action':if(a.action!=='submit'||String(a.body_arg||'').trim().length<5)fail('درخواست نامعتبر است.');rev.requests.unshift({id:uid(),own:true,team:cap,category:a.category_arg,body:String(a.body_arg).slice(0,1500),status:'registered',created_at:now()});return rev;
   case 'league_polls_view':if(!poll)fail('اطلاعات عمومی رأی‌گیری دریافت نشد.');return poll;
   case 'league_polls_action':{const p=poll?.polls?.find(v=>v.id===a.payload?.poll_id),n=Number(a.payload?.choice);if(a.action!=='vote'||!p||p.status!=='open'||p.my_vote!=null||!Number.isInteger(n)||n<0||n>=p.options.length)fail('رأی معتبر نیست.');p.my_vote=n;return poll;}
   case 'league_notices':return d.notices??[];
   case 'league_sport_records':if(!d.sport)fail('سوابق عمومی دریافت نشد.');return d.sport;
   case 'league_seasons_list':if(!d.seasons)fail('فهرست عمومی فصل‌ها دریافت نشد.');return d.seasons;
   case 'league_season_view':if(!d.archives?.[a.id_arg])fail('آرشیو عمومی دریافت نشد.');return d.archives[a.id_arg];
   case 'league_value_history':if(!Object.hasOwn(d.values||{},a.player_id_arg))fail('تاریخچه عمومی دریافت نشد.');return d.values[a.player_id_arg];
   case 'league_gallery_view':return {admin:false,images:[]};
   default:fail('این عملیات در محیط آزمایشی غیرفعال است.');
  }
 }
 return {rpc:async(name,a)=>{try{return {data:clone(run(name,a)),error:null}}catch(e){return {data:null,error:{message:e.message,code:'SANDBOX'}}}},storage:{from:()=>({download:async()=>({error:{message:'تصاویر خصوصی کپی نشده‌اند.'}})})},auth:Object.freeze({})}
}
const sandboxClient=makeSandbox(window.SANDBOX_DATA);
function sandboxStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}}
try{Object.defineProperty(window,'localStorage',{value:sandboxStorage()});Object.defineProperty(window,'sessionStorage',{value:sandboxStorage()})}catch{}
document.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(a&&!a.getAttribute('href').startsWith('#')&&!a.getAttribute('href').startsWith('blob:'))e.preventDefault()},true);
