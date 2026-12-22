/* Isolated synthetic demo only. Never import from the production site. */
(() => {
  'use strict';
  const requested=Number(new URLSearchParams(location.search).get('demoTeams')),teamCount=[3,5,6].includes(requested)?requested:([3,5,6].includes(Number(localStorage.getItem('league-qa-team-count')))?Number(localStorage.getItem('league-qa-team-count')):3);
  localStorage.setItem('league-qa-team-count',String(teamCount));
  const prefix='league-qa-demo-v2:'+teamCount+':', read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}},write=(key,value)=>localStorage.setItem(prefix+key,JSON.stringify(value));
  const clone=v=>JSON.parse(JSON.stringify(v));
  const mode=new URLSearchParams(location.search).get('demoRole');
  if(['player','captain','referee','manager','manager2','public'].includes(mode))write('role',mode);
  const role=()=>read('role','player');
  const teams=Array.from({length:teamCount},(_,i)=>'۸/'+('۰۱۲۳۴۵۶۷۸۹'[i+1]));
  const players=Array.from({length:teamCount*3},(_,i)=>({id:'demo-p'+(i+1),name:'بازیکن نمونه '+(i+1),team:teams[Math.floor(i/3)],position:['مهاجم','مدافع','دروازه‌بان'][i%3],number:i+1,foot:'راست',price:2+i%4,goals:9-i,cups:0,contract:'دائمی',note:'داده کاملاً ساختگی'}));
  const squad=teams.map((name,i)=>({name,points:Math.max(0,18-i*3),budget:(8+i*2)+' میلیون تومان',captain:players[i*3].name,cups:0,note:'تیم نمونه'}));
  const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  const fixtures=[{id:'demo-match-1',home:teams[0],away:teams[1],date:day(-2),slot:'2',status:'played',homeScore:2,awayScore:1},{id:'demo-match-2',home:teams[1],away:teams[2],date:day(1),slot:'3',status:'scheduled'},{id:'demo-match-3',home:teams[0],away:teams[2],date:day(2),slot:'4',status:'scheduled'}];
  const initial={league:{meta:{currentPlayersCount:players.length,activeTeamsCount:teamCount,seasonId:'demo-'+teamCount,seasonTitle:'فصل آزمایشی '+teamCount+' تیمی',seasonStatus:'active',championTarget:100},players,teams:squad,captains:squad.map(t=>({team:t.name,name:t.captain,note:'کاپیتان تأیید شده'})),weeklyFixtures:fixtures,activeFixtureWeek:'',weeklyDrawSettings:{},statuses:[],loans:[],resultsHistory:[],transferHistory:[],latestTransfers:[],removedPlayers:[],quickNotes:['تمام اطلاعات این نسخه ساختگی و مخصوص پیش‌نمایش است.'],gameRules:['قوانین نمایشی لیگ'],transferRules:['نقل‌وانتقال آزمایشی'],schedule8Azar:[],draw23Azar:[]},profiles:{},news:[{date:day(-1),category:'آزمایشی',title:'خبر نمونه لیگ',text:'این خبر فقط برای نمایش رابط بارگذاری شده است.'}],draws:[],support:[],channels:[]};
  const getState=()=>read('state',initial);
  const who=()=>role()==='manager2'?'demo-manager2':role()==='manager'?'demo-manager':role()==='captain'?'demo-captain':role()==='referee'?'demo-referee':'demo-player';
  const profile=()=>clone(players[role()==='captain'?0:role()==='referee'?6:1]);
  const user=()=>role()==='public'?null:{id:who(),email:who()+'@example.invalid',email_confirmed_at:'2026-12-01T00:00:00Z',app_metadata:{league_admin:['manager','manager2'].includes(role())}};
  const session=()=>user()?{user:user(),access_token:'synthetic-local-session'}:null;
  const isAdmin=()=>['manager','manager2'].includes(role());
  const isCaptain=()=>role()==='captain'?teams[0]:null;
  const applications=()=>read('applications',{'demo-referee':{id:'demo-referee',name:'داور نمونه',team:teams[2],status:'approved',note:'',letter:'نامه نمونه',decision:null},'demo-existing':{id:'demo-existing',name:'داوطلب نمونه',team:teams[1],status:'pending',note:'درخواست ساختگی قبلی',letter:'نامه نمونه',decision:null,can_approve:true}});
  const refActive=()=>role()==='referee'||applications()[who()]?.status==='approved';
  const windowData=()=>{const w=read('window',{opens_at:'2026-12-01T00:00:00+03:30',closes_at:'2026-12-14T00:00:00+03:30'}),now=Date.now();return {...w,open:now>=Date.parse(w.opens_at)&&now<Date.parse(w.closes_at),server_now:new Date(now).toISOString()}};
  const timing=()=>{const w=windowData();return {recruitment_open:w.open,recruitment_opens_at:w.opens_at,recruitment_closes_at:w.closes_at,server_now:w.server_now}};
  const ok=data=>({data:clone(data),error:null}),err=(message,code='42501')=>({data:null,error:{message,code}});
  const ref=(op,a={})=>{
    if(!user())return err('authentication required');
    const all=applications(),mine=all[who()],w=windowData(),name=isAdmin()?(a.name||'مدیر نمونه'):profile().name,letter='نامه رسمی آزمایشی\nاینجانب '+name+' درخواست عضویت داوطلبانه در تیم داوران را دارم.\n'+(a.note||'')+'\nمدیریت لیگ فوتبال';
    if(['settings','set_deadline','list','approve','reject','revoke'].includes(op)&&!isAdmin())return err('manager required');
    if(op==='set_deadline'){const x=Date.parse(a.opens_at),y=Date.parse(a.closes_at);if(!Number.isFinite(x)||!Number.isFinite(y)||x>=y)return err('invalid date range','P0001');write('window',{opens_at:a.opens_at,closes_at:a.closes_at});return ok(windowData())}
    if(op==='settings')return ok(w);
    if(op==='mine')return ok({status:mine?.status||'none',letter:mine?.letter,decision:mine?.decision,referee:refActive(),registered:refActive(),eligible:true,needs_name:isAdmin(),captain:!!isCaptain(),...timing()});
    if(op==='list')return ok({items:Object.values(all).filter(x=>x.status!=='withdrawn').map(x=>({...x,self:x.id===who(),can_approve:x.id!==who()&&x.status==='pending'})),...timing()});
    if(['preview','apply'].includes(op)&&!w.open)return err('referee recruitment is closed','22023');
    if(op==='preview')return ok({letter});
    if(op==='apply'){if(!a.consent||a.confirmed_letter!==letter)return err('confirm preview','P0001');all[who()]={id:who(),name,team:isAdmin()?null:profile().team,note:a.note||'',letter,status:'pending',decision:null};write('applications',all);return ok({status:'pending'})}
    if(op==='withdraw'){if(mine?.status!=='pending')return err('no pending application','P0001');mine.status='withdrawn';write('applications',all);return ok({status:mine.status})}
    if(['approve','reject','revoke'].includes(op)){const x=all[a.id];if(!x||a.id===who()||(op==='revoke'?x.status!=='approved':x.status!=='pending'))return err('invalid application');if(op==='approve'&&!a.consent)return err('manager confirmation required');x.status={approve:'approved',reject:'rejected',revoke:'revoked'}[op];x.decision=a.decision||null;write('applications',all);return ok({status:x.status})}
    return err('unsupported referee operation','22023');
  };
  const ops=()=>({admin:isAdmin(),referee:refActive(),captain_team:isCaptain(),fixtures:fixtures.map(f=>({...f,can_report:refActive()&&f.home!==profile().team&&f.away!==profile().team})),players,referees:[{id:'demo-referee',user_id:'demo-referee',label:'داور نمونه',active:true}],assignments:[],eligibility:[],attendance:[],lineups:[],reports:[],appeals:[]});
  const market=()=>({admin:isAdmin(),captain_team:isCaptain(),listings:[],managed_listings:[],requests:[],events:[],unread:0,published:true});
  const account=()=>({admin:isAdmin(),linked:!isAdmin(),captain_team:isCaptain(),profile:profile(),fixtures,contracts:[],requests:[],teams});
  function dispatch(n,p={}){
    const op=p.op,args=p.args||{};
    switch(n){
      case 'league_calls_feed':return ok(read('calls',[]).map(r=>({...r,status:Date.now()<Date.parse(r.starts)?'scheduled':Date.now()>=Date.parse(r.ends)?'ended':'active'})));
      case 'league_calls_publish':{
        if(!isAdmin())return err('manager required');
        const r=p.item||{},a=Date.parse(r.starts),b=Date.parse(r.ends),rows=read('calls',[]);
        if(!r.title?.trim()||!r.body?.trim()||r.title.length>45||r.body.length>1400||!Number.isFinite(a)||!Number.isFinite(b)||a>=b)return err('invalid range','22023');
        if(rows.some(x=>x.title===r.title&&x.starts===r.starts&&x.ends===r.ends))return err('duplicate','23505');
        if(r.sync===true){const result=ref('set_deadline',{opens_at:r.starts,closes_at:r.ends});if(result.error)return result}
        write('calls',[{...r,sync:r.sync===true,created:new Date().toISOString()},...rows]);return ok(null);
      }
      case 'get_league':return ok({state:getState(),revision:read('revision',1),rankHistory:[]});
      case 'save_league':if(!isAdmin())return err('manager required');if(p.n?.league&&p.n?.profiles){write('state',p.n);write('revision',read('revision',1)+1);return ok({ok:true})}return err('synthetic preview: unsupported save');
      case 'league_market_view':return ok(market());
      case 'league_ops_role':return ok({admin:isAdmin(),referee:refActive(),captain_team:isCaptain()});
      case 'league_ops_view':return ok(ops());
      case 'league_player_account_v1':return op==='view'?ok(account()):err('این عملیات فقط در سامانه آزمایشی واقعی قابل بررسی است.');
      case 'league_player_enroll_admin':{
        if(!isAdmin())return err('manager required');
        const rows=read('enrollment',[{id:'demo-p4',name:'بازیکن نمونه ۴',team:teams[1],login_name:'demo-p4',status:'ready'},{id:'demo-p5',name:'بازیکن نمونه ۵',team:teams[1],login_name:'demo-p5',status:'pending_verification',account_kind:'existing'}]);
        const issuer=role()==='manager';
        if(op==='list')return ok({players:rows.map(x=>({...x,can_finalize:!issuer&&x.status==='pending_verification'})),can_issue:issuer,reviewer_configured:true});
        const row=rows.find(x=>x.id===args.player_id);
        if(op==='issue'&&issuer&&args.consent&&row&&['ready','issued'].includes(row.status)&&['new','existing'].includes(args.account_kind)){row.status='issued';row.account_kind=args.account_kind;write('enrollment',rows);return ok({code:'0'.repeat(48),login_name:row.login_name,account_kind:row.account_kind})}
        if(op==='approve'&&!issuer&&args.consent&&row?.status==='pending_verification'){row.status='linked';write('enrollment',rows);return ok({status:'linked'})}
        return err('synthetic authorization required');
      }
      case 'league_account_manage_v1':if(!isAdmin())return err('manager required');if(op==='list_referees')return ref('list',args);if(op==='list_players')return ok({items:[]});return err('unsupported');
      case 'league_referee_application_v1':return ref(op,args);
      case 'league_referee_appeal_v1':return ok({items:[],cards:[],fixtures:[]});
      case 'league_assistant_identity_v1':return user()?ok({label:isAdmin()?'مدیر نمونه':profile().name,role:isAdmin()?'مدیر':'بازیکن',team:isAdmin()?null:profile().team}):err('auth');
      case 'league_assistant_snapshot_v1':return user()?ok({authorized:true,state:getState(),revision:1,team:profile().team}):err('auth');
      case 'league_assistant_learning_v1':return ok({items:[]});
      case 'league_contracts_view':return ok({admin:isAdmin(),history:[],offers:[],durations:[3,7,14],contracts:[]});
      case 'league_review_view':return ok({admin:isAdmin(),captain_team:isCaptain(),requests:[]});
      case 'league_seasons_list':return ok({current:{title:getState().league.meta.seasonTitle,id:getState().league.meta.seasonId},archives:[],drafts:[]});
      case 'league_polls_view':return ok({admin:isAdmin(),can_vote:!!user(),polls:[]});
      case 'league_gallery_view':return ok({admin:isAdmin(),images:[]});
      case 'league_sport_records':return ok({current_season:'demo-season',records:[],transfers:[]});
      case 'league_notices':case 'league_value_history':return ok([]);
      default:return err('عملیات خارج از محدوده شبیه‌سازی است؛ هیچ داده واقعی تغییر نکرد.');
    }
  }
  const promise=v=>{const p=Promise.resolve(v);p.abortSignal=()=>p;return p};
  const sdk={createClient:()=>({auth:{getUser:async()=>({data:{user:user()}}),getSession:async()=>({data:{session:session()}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signInWithPassword:async()=>({data:{session:session()},error:null}),signOut:async()=>{write('role','public');return {error:null}},resetPasswordForEmail:async()=>err('غیرفعال در پیش‌نمایش'),updateUser:async()=>err('غیرفعال در پیش‌نمایش')},rpc:(n,p)=>promise(dispatch(n,p)),storage:{from:()=>({createSignedUrl:async()=>err('preview only')})}})};
  window.supabase=sdk;
  // Refuse outbound network access even if a future runtime path calls fetch.
  const realFetch=window.fetch.bind(window);
  window.fetch=(resource,opts)=>{const u=new URL(resource instanceof Request?resource.url:resource,location.href);return u.origin===location.origin&&(!opts?.method||['GET','HEAD'].includes(opts.method.toUpperCase()))?realFetch(resource,opts):Promise.reject(Error('Isolated preview: network blocked'))};
  document.addEventListener('DOMContentLoaded',()=>{
    const banner=document.createElement('div');banner.id='isolated-preview-banner';banner.dir='rtl';banner.style.cssText='padding:8px 12px;background:#24466b;color:#fff;text-align:center;font:13px/1.5 Tahoma,Arial,sans-serif;position:relative;z-index:10000';banner.textContent='پیش‌نمایش خصوصی · داده ساختگی · ';
    const a=document.createElement('a');a.textContent='تغییر حساب آزمایشی';a.href='/preview-launch.html';a.target='_top';a.style.color='#fff';banner.append(a);document.body.prepend(banner);
  });
})();

