/* Isolated synthetic demo only. Never import from the production site. */
(() => {
  'use strict';
  const requested=Number(new URLSearchParams(location.search).get('demoTeams')),teamCount=[3,4,5,6].includes(requested)?requested:([3,4,5,6].includes(Number(localStorage.getItem('league-qa-team-count')))?Number(localStorage.getItem('league-qa-team-count')):3);
  localStorage.setItem('league-qa-team-count',String(teamCount));
  const modeQuery=new URLSearchParams(location.search).get('demoNormalized');if(modeQuery==='1'||modeQuery==='0')localStorage.setItem('league-qa-normalized-mode',modeQuery);const normalized=localStorage.getItem('league-qa-normalized-mode')==='1';
  const prefix='league-qa-demo-v2:'+teamCount+':'+(normalized?'normalized:':''), read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}},write=(key,value)=>localStorage.setItem(prefix+key,JSON.stringify(value));
  const clone=v=>JSON.parse(JSON.stringify(v));
  const mode=new URLSearchParams(location.search).get('demoRole');
  if(['player','captain','referee','manager','manager2','public'].includes(mode))write('role',mode);
  const role=()=>read('role','player');
  const demoRecovery=new URLSearchParams(location.search).get('demoPasswordRecovery')==='1';
  const teams=Array.from({length:teamCount},(_,i)=>'۸/'+('۰۱۲۳۴۵۶۷۸۹'[i+1]));
  const players=Array.from({length:teamCount*3},(_,i)=>({id:'demo-p'+(i+1),name:'بازیکن نمونه '+(i+1),team:teams[Math.floor(i/3)],position:['مهاجم','مدافع','دروازه‌بان'][i%3],number:i+1,foot:'راست',price:2+i%4,goals:9-i,cups:0,contract:'دائمی',note:'داده کاملاً ساختگی'}));
  const squad=teams.map((name,i)=>({name,points:Math.max(0,18-i*3),budget:(8+i*2)+' میلیون تومان',captain:players[i*3].name,cups:0,note:'تیم نمونه'}));
  const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  const specialPreview=new URLSearchParams(location.search).get('demoSpecialFinals')==='1';
  const fixtures=specialPreview?[{id:'slot2',home:teams[0],away:teams[1],date:'2026-12-28',slot:'2',status:'scheduled'},{id:'slot5',home:teams[3],away:teams[0],date:'2026-12-28',slot:'5',status:'scheduled'},{id:'demo-match-1',home:teams[0],away:teams[1],date:day(-2),slot:'2',status:'played',homeScore:2,awayScore:1},{id:'demo-match-2',home:teams[1],away:teams[2],date:day(5),slot:'3',status:'scheduled'},{id:'demo-match-3',home:teams[0],away:teams[2],date:day(6),slot:'4',status:'scheduled'}]:[{id:'demo-match-1',home:teams[0],away:teams[1],date:day(-2),slot:'2',status:'played',homeScore:2,awayScore:1},{id:'demo-match-2',home:teams[1],away:teams[2],date:day(1),slot:'3',status:'scheduled'},{id:'demo-match-3',home:teams[0],away:teams[2],date:day(2),slot:'4',status:'scheduled'}];
  const initial={league:{meta:{currentPlayersCount:players.length,activeTeamsCount:teamCount,seasonId:'demo-'+teamCount,seasonTitle:'فصل آزمایشی '+teamCount+' تیمی',seasonStatus:'active',championTarget:100},players,teams:squad,captains:squad.map(t=>({team:t.name,name:t.captain,note:'کاپیتان تأیید شده'})),weeklyFixtures:fixtures,activeFixtureWeek:'',weeklyDrawSettings:{},statuses:[],loans:[],resultsHistory:[],transferHistory:[],latestTransfers:[],removedPlayers:[],quickNotes:['تمام اطلاعات این نسخه ساختگی و مخصوص پیش‌نمایش است.'],gameRules:["بازیکن تعویض‌شده فقط وقتی می‌تواند دوباره وارد زمین شود که داور تعویض او را اجباری تشخیص دهد.","بازیکن اخراجی تا پایان همان بازی حق بازگشت ندارد و با اخراج دو بازیکن در یک بازی، مسابقه همان‌جا با نتیجه جاری پایان می‌یابد.","اعتراض شدید به داور به‌ترتیب اخطار، کارت زرد و کارت قرمز دارد و در صورت تشخیص رشوه، داور می‌تواند مستقیم کارت قرمز بدهد.","بازیکن با دریافت دو کارت زرد در دو بازی پشت سر هم، یک جلسه محروم می‌شود.","دریافت کارت قرمز موجب دو جلسه محرومیت می‌شود؛ بازیکن اخراجی حق بازگشت به همان بازی را ندارد.","بی‌ادبی و ناسزا گفتن موجب پنج جلسه محرومیت می‌شود.","دروازه‌بان با دریافت دو کارت زرد در دو بازی، سه جلسه محروم می‌شود.","دو داور کمکی هم پشت هر دروازه حضور دارند.","با درخواست VAR از سوی کاپیتان، صحنه با هماهنگی داور و داوران کمکی بررسی می‌شود.","در پاور پلی، تیم عقب‌افتاده با اختلاف چهار گل می‌تواند یک بازیکن و با اختلاف شش گل دو بازیکن اضافه کند.","در حالت عادی هر تیم با ۴ بازیکن در زمین بازی می‌کند؛ افزایش تعداد نفرات فقط طبق قانون پاور پلی مجاز است. ترکیب احتمالی هر تیم ۴ نفره است.","تعداد بازیکنان عضو هر تیم نباید کمتر از ۴ نفر باشد و سقف تعداد اعضای تیم وجود ندارد.","بازیکنان فصل جدید را با تیم فعلی خود شروع می‌کنند؛ نقل‌وانتقالات و افتخارات فصل‌های قبل حفظ می‌شوند.","برای تشکیل تیم جدید، ابتدا بازیکنان همان کلاس باید با یکدیگر به توافق برسند و نام تیم، فهرست بازیکنان و کاپیتان به مدیریت اعلام شود. جذب بازیکن کلاس دیگر در ادامه فصل فقط طبق قوانین نقل‌وانتقالات مجاز است.","هدف فعلی قهرمانی لیگ رسیدن به ۱۰۰ امتیاز است (فعلاً). برد ۳ امتیاز، مساوی ۱ امتیاز و باخت صفر امتیاز دارد. اگر امتیاز تیم‌ها مساوی باشد، تفاضل گل ملاک رتبه‌بندی است.","زنگ‌های دوم، سوم و پنجم هرکدام ۱۵ دقیقه و زنگ چهارم ۲۵ دقیقه است. قرعه‌کشی طبق برنامه هفته انجام می‌شود و هر تیم امکان انجام دست‌کم ۳ مسابقه در روز را دارد.","داور باید حساب بازیکنی فعال و عضویت تأییدشده در مرکز داوری داشته باشد. داوری مسابقه تیم خود مجاز نیست. در قرعه‌کشی، داوران واجد شرایط با توجه به امتیاز و بی‌طرفی انتخاب می‌شوند؛ به داوران کم‌امتیاز بازی کمتری می‌رسد.","هر اعتراض داوری که مدیریت آن را به‌عنوان خطای مستقل تأیید کند، ۱۰ امتیاز از داور کم می‌کند. اعتراض تکراری درباره همان خطا دوباره امتیاز کم نمی‌کند.","داور گزارش داوری را ثبت می‌کند؛ ثبت و انتشار نتیجه رسمی و اصلاح آن فقط توسط مدیر اصلی لیگ مجاز است. گل‌زن، پاس گل یا نوع گل (پنالتی، کاشته یا بدون پاس گل)، کارت‌ها، دقایق بازی و بهترین بازیکن، مدافع و دروازه‌بان طبق اطلاعات واقعی ثبت می‌شوند.","پنالتی‌های تعیین‌کننده برنده جام از نتیجه وقت قانونی جدا ثبت می‌شوند. در سوپرجام قهرمان جام حذفی برابر قهرمان لیگ بازی می‌کند؛ جام‌های ثبت‌شده به پرونده تیم و بازیکنان قهرمان اضافه می‌شوند.","مسابقات در روزهای تعطیل رسمی اعلام‌شده برگزار نمی‌شوند؛ تغییرات برنامه از طریق اطلاعیه رسمی اعلام می‌شود.","افتخارات و نتایج هر فصل در آرشیو همان فصل حفظ می‌شوند و با آغاز فصل جدید به آمار جاری اضافه نمی‌شوند.","فعال‌سازی پرونده و حساب بازیکن پس از تأیید یک مدیر مجاز لیگ کافی است؛ مدیر صادرکننده کد یا مدیر دیگر می‌تواند آن را تأیید کند."],transferRules:["بودجه مجازی هر تیم در آغاز فصل ۲۰ میلیون تومان است.","در ساعت ۰۰:۰۰ روز اول هر ماه شمسی به وقت ایران، بودجه هر تیم فعال به‌صورت خودکار دقیقاً روی ۲۰ میلیون تومان تنظیم می‌شود؛ موجودی قبلی به ماه بعد منتقل نمی‌شود.","محدودیت تعداد خرید یا قرضی وجود ندارد؛ حداقل تعداد اعضای هر تیم ۴ نفر است و هیچ انتقالی نباید تیم را از حداقل مجاز خارج کند.","امتیاز جدول مستقل از بودجه است و نقل‌وانتقالات یا ریست بودجه آن را تغییر نمی‌دهند.","ارزش پایه بازیکن یکی از اعداد صحیح ۱، ۲، ۳، ۴، ۵ یا ۶ میلیون تومان است. هیچ ارزش اعشاری برای بازیکن وجود ندارد.","پس از هر ۳ بازی جدید با عملکرد معتبر، اگر میانگین امتیاز عملکرد حداقل ۸۰ باشد، ارزش پایه یک میلیون افزایش می‌یابد؛ اگر کمتر از ۴۰ باشد، یک میلیون کاهش می‌یابد؛ در غیر این صورت ثابت می‌ماند. محدودۀ ۱ تا ۶ رعایت می‌شود. بازی نکردن یا مصدومیت به‌تنهایی موجب کسر ارزش نیست.","انتقال دائمی نیازمند موافقت بازیکن، موافقت تیم مبدأ در حالت عادی و تأیید نهایی مدیریت است. انتقال بدون رضایت بازیکن انجام نمی‌شود.","اگر بازیکن موافق باشد ولی تیم فروشنده مخالف باشد، هزینه انتقال دو برابر قیمت بازیکن می‌شود.","خرید دائمی: هزینه از بودجه خریدار کم و به بودجه تیم فروشنده اضافه می‌شود.","هزینه انتقال قرضی نصف قیمت پایه و به میلیون کامل به پایین گرد می‌شود؛ برای مثال بازیکن ۵ میلیونی ۲ میلیون و بازیکن ۳ میلیونی ۱ میلیون هزینه دارد. استثنا: بازیکن ۱ میلیونی ۵۰۰ هزار تومان.","معاوضه با ارزش برابر بدون اختلاف قیمت است و در ارزش نابرابر، اختلاف باید پرداخت شود مگر اینکه شرط دیگری اعلام شود.","جذب بازیکن آزاد با پرداخت کل قیمت پایه انجام می‌شود؛ اگر صریحاً رایگان اعلام شود، هزینه صفر است.","قرارداد ورزشی با مدت ۳، ۴، ۵، ۶، ۷ یا ۸ هفته (حدود دو ماه) یا تا پایان فصل تنظیم می‌شود.","بند فسخ (در صورت تعیین) مبلغ صحیح بین ۱ تا ۲۰ میلیون تومان است؛ مبلغ بند فسخ با ارزش پایه بازیکن متفاوت است و فعال شدن آن نیز به رضایت بازیکن و تأیید مدیریت نیاز دارد.","قرارداد از زمان تأیید معتبر است. هر هفته شامل پنج روز عادی لیگ است؛ پنجشنبه، جمعه و هر تعطیلی رسمی اعلام‌شده در تقویم لیگ، حتی یک روز، از شمارش مدت قرارداد حذف می‌شود. هنگام تمدید، باقی‌مانده قرارداد قبلی به مدت جدید اضافه می‌شود.","پس از پایان مهلت عمومی تنظیم قرارداد اولیه، بازار نقل‌وانتقالات خودکار باز می‌شود و بازیکنانی که قرارداد معتبر ندارند به‌صورت خودکار در لیست فروش قرار می‌گیرند. مهلت اختصاصی هر تیم طبق آخرین اعلام رسمی مدیریت رعایت می‌شود.","بازیکن بدون قرارداد که به صورت خودکار در لیست فروش قرار گرفته فقط توسط مدیر اصلی به‌صورت دستی از آن خارج می‌شود. کاپیتان همچنان می‌تواند برای بازیکن تیم خود قرارداد تنظیم یا تمدید کند؛ پس از تأیید قرارداد، بازیکن خودکار از لیست فروش خارج می‌شود.","داشتن بند فسخ به معنای قرار داشتن در لیست فروش نیست؛ فهرست فروش و بندهای فسخ در سایت جدا هستند.","تمام مبالغ این لیگ مجازی هستند و فقط در سامانه لیگ برای محاسبه بودجه و نقل‌وانتقالات کاربرد دارند."],schedule8Azar:[],draw23Azar:[]},profiles:{},news:[{date:day(-1),category:'آزمایشی',title:'خبر نمونه لیگ',text:'این خبر فقط برای نمایش رابط بارگذاری شده است.'}],draws:[],support:[],channels:[]};
  const teamNewsPreview=new URLSearchParams(location.search).get('demoTeamNews')==='1'||read('team-news-preview',false)===true;
  if(teamNewsPreview)write('team-news-preview',true);
  const teamNewsDraft={"news_id":"news:c63bff04-a2cb-46f2-a118-400fd1ec8f31","date":"۱۴۰۵ دی ۴, جمعه","category":"اطلاعیه رسمی","title":"📢 اطلاعیه تیم‌بندی فصل جدید لیگ فوتبال","text":"⚽ در آغاز فصل جدید، تمام بازیکنان مانند گذشته در تیم کلاس خود قرار می‌گیرند؛ برای مثال، بازیکنان کلاس ۸/۳ عضو تیم ۸/۳ خواهند بود.\n\n👥 برای تشکیل تیم جدید، ابتدا فقط با بازیکنان کلاس خود به توافق برسید و سپس *نام اختصاصی تیم، فهرست بازیکنان و نام کاپیتان* را برای من ارسال کنید.\n\n💰 جذب بازیکن از کلاس‌های دیگر هنگام تشکیل تیم مجاز نیست؛ اما در ادامه فصل، خرید بازیکن با بودجه تیم و مطابق قوانین نقل‌وانتقالات امکان‌پذیر خواهد بود.\n\n🎨 ارسال طرح لوگوی تیم اختیاری است. در صورت عدم ارسال، لوگو طراحی می‌شود و پس از تأیید شما در سایت قرار می‌گیرد.\n\n📘 *قوانین مانند فصل گذشته است.* برای مطالعه یا مرور قوانین لیگ، به بخش قوانین سایت مراجعه کنید:\nhttps://league-football.github.io/#rules\n\nمدیریت لیگ فوتبال"};
  const themeNewsPreview=new URLSearchParams(location.search).get('demoPosterThemes')==='1'||read('poster-theme-preview',false)===true;
  if(themeNewsPreview){write('poster-theme-preview',true);if(!read('calls',[]).length)write('calls',[{news_key:'call:00000000-0000-4000-8000-000000000001',title:'فراخوان آزمایشی لیگ',body:'محتوای نمونه برای بررسی پوستر',starts:'2026-12-24T05:30:00Z',ends:'2026-12-31T12:30:00Z',created:'2026-12-24T00:00:00Z',server_now:'2026-12-25T10:00:00Z',sync:false}]);}
  const historicalPosterFixtures=[
   ['📢 اطلاعیه آغاز فصل جدید لیگ فوتبال','۱۴۰۵/۱۰/۱'],
   ['پایان رسمی فصل لیگ فوتبال','۱۴۰۵/۰۹/۲۸'],
   ['پایان مهلت عضویت در تیم داوری','۱۴۰۵/۰۹/۲۲'],
   ['تعویق مسابقات لیگ فوتبال تا اطلاع ثانوی','۱۴۰۵/۰۹/۱۹'],
   ['دستیار هوشمند لیگ','۱۴۰۵/۰۹/۱۷']
  ].map(([title,date],i)=>({news_id:'news:00000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),title,date,category:'اطلاعیه رسمی',text:'فقط نمونه آزمایشی برای بررسی نسخه پوستر.'}));
  const getState=()=>{const v=read('state',initial);if(new URLSearchParams(location.search).get('demoEventNews')==='1'){for(const [i,title,body] of [[901,'🏆 فینال جام حذفی و سوپرجام','زنگ سوم؛ مدیریت لیگ فوتبال'],[902,'📢 آغاز رسمی نقل‌وانتقالات فصل جدید','لیست فروش؛ مدیریت لیگ فوتبال'],[903,'📢 تعطیلی مسابقات لیگ فوتبال','سه‌شنبه ۸ دی تا پایان چهارشنبه ۲۳ دی؛ امتحانات مدرسه. مدیریت لیگ فوتبال']]){const id='news:00000000-0000-4000-8000-'+String(i).padStart(12,'0');if(!v.news.some(n=>n.news_id===id))v.news.push({news_id:id,title,text:body,date:'۱۴۰۵ دی ۷, دوشنبه',category:i===903?'تعطیلی رسمی':'اطلاعیه رسمی'})}}if(teamNewsPreview||themeNewsPreview){for(const row of v.news)if(row.title==='خبر نمونه لیگ')row.date='2026-12-23';}if(teamNewsPreview&&!v.news.some(n=>n.news_id===teamNewsDraft.news_id))v.news.push(clone(teamNewsDraft));if(themeNewsPreview){if(!v.news.some(n=>n.news_id===teamNewsDraft.news_id))v.news.push(clone(teamNewsDraft));for(const row of historicalPosterFixtures)if(!v.news.some(n=>n.news_id===row.news_id))v.news.push(clone(row))}return v};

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
  const contractPhase=new URLSearchParams(location.search).get('demoContractWindow');if(['before','after'].includes(contractPhase))write('contract-window-preview',contractPhase);
  const demoTeamExtension=new URLSearchParams(location.search).get('demoTeamExtension');if(['open','closed'].includes(demoTeamExtension))write('contract-team-extension-preview',demoTeamExtension);const contractSetup=()=>{const phase=read('contract-window-preview',null),extension=read('contract-team-extension-preview',null);return phase?{cutoff_at:'2026-12-27T20:30:00Z',market_open:phase==='after',processed:phase==='after',...(extension?{team_extensions:[{team:'۸/۴',cutoff_at:'2026-12-28T20:30:00Z',open:extension==='open',processed:extension==='closed'},{team:'۸/۱',cutoff_at:'2026-12-28T04:30:00Z',open:extension==='open',processed:extension==='closed'}]}:{})}:null};
  const market=()=>({admin:isAdmin(),captain_team:isCaptain(),listings:contractSetup()?.market_open?[{player_id:players[1].id,seller:players[1].team,price:players[1].price,valid:true}]:[],managed_listings:new URLSearchParams(location.search).get('demoForcedSale')==='1'&&role()!=='public'?[{player_id:players[1].id,seller:players[1].team,price:players[1].price,valid:true,can_remove:role()==='manager'}]:[],requests:[],events:[],unread:0,published:true,release_clauses:new URLSearchParams(location.search).get('demoClauseIsolation')==='1'?[{player_id:players[3].id,seller:players[3].team,price:3,eligible:true},{player_id:players[4].id,seller:players[4].team,price:4,eligible:true}]:[],initial_setup:contractSetup()});
  const demoTrophies=new URLSearchParams(location.search).get('demoSpecialTrophies')==='1';
  const trophyRows=()=>demoTrophies?[{id:'demo:cup-final',kind:'cup-final',teamId:teams[0],teamName:teams[0],date:'2026-12-28',playerIds:players.filter(p=>p.team===teams[0]).map(p=>p.id)},{id:'demo:supercup',kind:'supercup',teamId:teams[1],teamName:teams[1],date:'2026-12-28',playerIds:players.filter(p=>p.team===teams[1]).map(p=>p.id)}]:[];
  const account=()=>{const p=profile(),specialHonors=trophyRows().filter(h=>h.playerIds.includes(p.id));return {admin:isAdmin(),linked:!isAdmin(),captain_team:isCaptain(),profile:{...p,cups:p.cups+specialHonors.length,specialHonors},fixtures,contracts:[],requests:[],teams};};
  // Preview-only season core. Local synthetic records; never production-ready.
  const coreRecords=()=>read('core-records',{});
  const coreCurrent=()=>{const l=getState().league;return {id:l.meta.seasonId,title:l.meta.seasonTitle,status:read('experience-status',l.meta.seasonStatus||'unknown'),current:true,revision:normalized?1:null,server_now:new Date().toISOString(),updated_at:'2026-12-01T00:00:00Z',notice_key:'static:season-start-1405',teams:l.teams.map(t=>({id:t.id||t.name,name:t.name})),honors:[],specialHonors:trophyRows()}};
  const corePublic=(x)=>x&&['draft','ready'].includes(x.status)?null:x?{id:x.id,title:x.title,status:x.status,current:false,revision:x.revision,server_now:new Date().toISOString(),updated_at:null,teams:x.teams.map(t=>({id:t.id,name:t.name,initialBudget:t.initialBudget,initialPoints:t.initialPoints})),honors:[]}:null;
  const coreTeamValid=(items,ready=false)=>{
    if(!Array.isArray(items)||items.length>64||ready&&items.length<2)return false;
    const ids=new Set(),names=new Set(),playersSeen=new Set();
    for(const t of items){
      if(!t||!/^[-A-Za-z0-9_]{1,40}$/.test(t.id)||!t.name?.trim()||ids.has(t.id)||names.has(t.name.trim())||!Array.isArray(t.playerIds))return false;
      ids.add(t.id);names.add(t.name.trim());
      for(const value of [t.initialBudget,t.initialPoints])if((ready||value!=null)&&(!Number.isSafeInteger(value)||value<0||value>999999999))return false;
      for(const pid of t.playerIds){if(playersSeen.has(pid)||!players.some(p=>p.id===pid))return false;playersSeen.add(pid);}
      if((ready||t.captainId!=null)&&!t.playerIds.includes(t.captainId))return false;
    }return true;
  };
  const contractPolicyValid=(p,teams)=>p?.approved===true&&p.approvalMode==='any-manager'&&Array.isArray(p.durations)&&p.durations.length>=1&&p.durations.length<=7&&p.durations.every(x=>['3','7','14','30','60','90','season'].includes(x))&&new Set(p.durations).size===p.durations.length&&Array.isArray(p.oneStepTeamIds)&&p.oneStepTeamIds.every(x=>typeof x==='string'&&teams.some(t=>t.id===x))&&new Set(p.oneStepTeamIds).size===p.oneStepTeamIds.length;
  const corePolicyValid=(r,teams)=>!!r&&r.approved===true&&r.budgetCarryover==='none'&&r.contractCarryover==='reviewed'&&r.suspensionCarryover==='reviewed'&&contractPolicyValid(r.contractPolicy,teams)&&r.competitionFormat?.trim().length>=3&&Array.isArray(r.tieBreakers)&&r.tieBreakers.length>0&&r.tieBreakers.length<=3&&r.tieBreakers.every(x=>['goalDifference','goalsFor','wins'].includes(x))&&new Set(r.tieBreakers).size===r.tieBreakers.length&&typeof r.requireApprovedLineups==='boolean'&&r.awardWeekBasis==='season_start'&&Array.isArray(r.awardPositions)&&r.awardPositions.length>=1&&r.awardPositions.length<=32&&r.awardPositions.every(x=>typeof x==='string'&&x.length>=1&&x.length<=40&&x.trim()===x)&&new Set(r.awardPositions.map(x=>x.toLowerCase())).size===r.awardPositions.length&&(r.maxMeetings==null||Number.isSafeInteger(r.maxMeetings)&&r.maxMeetings>=1&&r.maxMeetings<=20)&&[r.minRoster,r.championTarget,r.win,r.draw,r.loss].every(Number.isSafeInteger)&&r.minRoster>0&&r.championTarget>0&&[r.win,r.draw,r.loss].every(x=>x>=0)&&Array.isArray(r.allowedSlots)&&r.allowedSlots.length>0&&r.allowedSlots.every(x=>[2,3,4,5].includes(x))&&new Set(r.allowedSlots).size===r.allowedSlots.length&&Array.isArray(r.allowedWeekdays)&&r.allowedWeekdays.length>0&&r.allowedWeekdays.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=6)&&new Set(r.allowedWeekdays).size===r.allowedWeekdays.length&&Array.isArray(r.excludedDates)&&r.excludedDates.every(x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x)&&[1,2].includes(r.cupFormat?.legs)&&['allowed','not-allowed'].includes(r.cupFormat?.penaltyPolicy);
  function coreAct(op,args){
    if(!isAdmin())return err('manager required');const rows=coreRecords(),id=args.id,x=rows[id];
    if(op==='view')return x?ok(x):err('unknown season','P0001');
    const events=read('core-events',{}),key=who()+':'+args.requestKey;
    if(!args.requestKey||!/^[-A-Za-z0-9_]{1,40}$/.test(id||''))return err('invalid request','P0001');
    if(events[key])return events[key].op===op&&JSON.stringify(events[key].args)===JSON.stringify(args)&&x?ok(x):err('request key collision','P0001');
    if(op==='create'){
      if(x||id===coreCurrent().id||!args.title?.trim()||!args.startDate||!coreTeamValid(args.teams))return err('invalid or duplicate draft','P0001');
      rows[id]={id,title:args.title,startDate:args.startDate,endDate:args.endDate||null,rules:args.rules||{},teams:args.teams,revision:0,status:'draft'};
    }else{
      if(!x||args.expectedRevision!==x.revision)return err('season revision conflict','PT409');
      if(op==='update'){if(x.status!=='draft'||!coreTeamValid(args.teams))return err('invalid draft','P0001');Object.assign(x,{title:args.title,startDate:args.startDate,endDate:args.endDate,rules:args.rules,teams:args.teams});}
      else if(op==='ready'){if(x.status!=='draft'||!corePolicyValid(x.rules,x.teams)||!coreTeamValid(x.teams,true)||x.teams.some(t=>t.playerIds.length<x.rules.minRoster))return err('explicit rules, roster, captain and initial values required','P0001');x.status='ready';}
      else if(op==='draft'){if(x.status!=='ready')return err('invalid transition','P0001');x.status='draft';}
      else if(op==='activate')return err('Independent release certificate absent or stale; synthetic preview cannot activate a real season','P0001');
      else return err('synthetic preview: unavailable','P0001');
      x.revision++;
    }
    events[key]={op,args};write('core-records',rows);write('core-events',events);return ok(rows[id]);
  }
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
      case 'league_news_pins_feed_v1':{const rows=read('news-pins',[]);return ok({server_now:new Date().toISOString(),items:rows.map(news_key=>({news_key,pinned_at:new Date().toISOString(),expires_at:null,referee_opens_at:null})),revision:read('news-pins-revision',0)})}
      case 'league_news_pin_set_v2':{if(!isAdmin())return err('manager required','42501');const rev=read('news-pins-revision',0);if(p.expected_revision_arg!==rev)return err('revision conflict','PT409');if(!getState().news.some(x=>x.news_id===p.key_arg)&&!String(p.key_arg).startsWith('static:'))return err('unknown article','22023');let keys=read('news-pins',[]).filter(k=>k!==p.key_arg);if(p.pinned_arg)keys.unshift(p.key_arg);write('news-pins',keys);write('news-pins-revision',rev+1);return ok({pinned:p.pinned_arg,revision:rev+1})}
      case 'get_league':return ok({state:getState(),revision:read('revision',1),rankHistory:[]});
      case 'league_save_reasoned':{if(!isAdmin())return err('manager required','42501');const current=read('revision',1);if(p.expected_revision!==current)return err('revision conflict','PT409');if(!p.new_state?.league||!p.new_state?.profiles||!Array.isArray(p.new_state.news))return err('synthetic preview: invalid state','22023');write('state',p.new_state);write('revision',current+1);return ok(current+1)}
      case 'save_league':if(!isAdmin())return err('manager required');if(p.n?.league&&p.n?.profiles){write('state',p.n);write('revision',read('revision',1)+1);return ok({ok:true})}return err('synthetic preview: unsupported save');
      case 'league_market_view':return ok(market());
      case 'league_ops_role':return ok({admin:isAdmin(),referee:refActive(),captain_team:isCaptain()});
      case 'league_ops_view':return ok(ops());
      case 'league_player_account_v1':return op==='view'?ok(account()):err('این عملیات فقط در سامانه آزمایشی واقعی قابل بررسی است.');
      case 'league_player_enroll_admin':{
        if(!isAdmin())return err('manager required');
        const rows=read('enrollment',[{id:'demo-p4',name:'بازیکن نمونه ۴',team:teams[1],login_name:'demo-p4',status:'ready'},{id:'demo-p5',name:'بازیکن نمونه ۵',team:teams[1],login_name:'demo-p5',status:'pending_verification',account_kind:'existing'}]);
        if(demoRecovery&&!rows.some(x=>x.id==='demo-p1'))rows.push({id:'demo-p1',name:'بازیکن نمونه ۱',team:teams[0],login_name:'demo-p1',status:'linked'});
        const issuer=role()==='manager';
        if(op==='list')return ok({players:rows.map(x=>({...x,can_finalize:!issuer&&x.status==='pending_verification'})),can_issue:issuer,reviewer_configured:true});
        const row=rows.find(x=>x.id===args.player_id);
        if(op==='issue'&&issuer&&args.consent&&row&&['ready','issued'].includes(row.status)&&['new','existing'].includes(args.account_kind)){row.status='issued';row.account_kind=args.account_kind;write('enrollment',rows);return ok({code:'0'.repeat(48),login_name:row.login_name,account_kind:row.account_kind})}
        if(op==='approve'&&!issuer&&args.consent&&row?.status==='pending_verification'){row.status='linked';write('enrollment',rows);return ok({status:'linked'})}
        return err('synthetic authorization required');
      }
      case 'league_season2_account_view_v1': { const r=p.role_arg; if(!user()||r==='admin'&&!isAdmin()||r==='captain'&&!isCaptain()||r==='player'&&isAdmin())return err('role required'); const t=r==='captain'?isCaptain():r==='player'?profile().team:null; return ok({role:r,normalized,normalized_appeals:[],normalized_appeal_choices:[],season_id:getState().league.meta.seasonId,server_day:day(0),team:t,team_summary:t?squad.find(x=>x.name===t):null,contracts:[],fixtures:t?fixtures.filter(f=>f.home===t||f.away===t):[],referee_active:r==='referee'&&refActive(),reports:[],appeals:[],counts:r==='admin'?{referee_applications:Object.values(applications()).filter(x=>x.status==='pending').length,player_requests:0,reports:0,contracts:0,appeals:0}:r==='captain'?{offers:0}:{}}); }
      case 'league_account_manage_v1':if(!isAdmin())return err('manager required');if(op==='list_referees')return ref('list',args);if(op==='list_players')return ok({items:[]});return err('unsupported');
      case 'league_referee_application_v1':return ref(op,args);
      case 'league_referee_appeal_v1':return ok({items:[],cards:[],fixtures:[]});
      case 'league_referee_feedback_v1':if(!user()||!refActive())return err('referee required');return ok({role:'referee',fixtures:[{fixtureId:fixtures[0].id,home:fixtures[0].home,away:fixtures[0].away,date:fixtures[0].date,status:'played'}],findings:[{appealId:'demo-appeal-1',findingId:'demo-incident-1',fixtureId:fixtures[0].id,category:'decision',status:'approved',managerUpheld:true,faultConfirmed:true,revision:1}]});
      case 'league_performance_self_v1':if(!user()||p.role_arg==='referee'&&!refActive()||!['referee','player'].includes(p.role_arg))return err('own role required');return ok(p.role_arg==='referee'?{role:'referee',eligible:true,policyApproved:true,policyActive:true,score:90,components:{refereeFaults:1,deductions:10},assignmentPriority:90}:{role:'player',eligible:true,policyApproved:true,policyActive:true,score:82,marketValueMillion:4,components:{goals:12,assists:8,discipline:0}});
      case 'league_performance_monthly_v1':if(p.sid!==getState().league.meta.seasonId)return err('season unavailable');return ok({status:'ready',month:'1405-09',teams:[{label:teams[0],rank:1,score:88}],matches:[{label:teams[0]+' – '+teams[1],rank:1,score:87,date:fixtures[0].date}],people:[{kind:'player',label:'بازیکن نمونه ۱',rank:1,score:82},{kind:'referee',label:'داور نمونه',rank:1,score:90}]});

      case 'league_assistant_identity_v1':return user()?ok({label:isAdmin()?'مدیر نمونه':profile().name,role:isAdmin()?'مدیر':'بازیکن',team:isAdmin()?null:profile().team}):err('auth');
      case 'league_assistant_snapshot_v1':return user()?ok({authorized:true,state:getState(),revision:1,team:profile().team}):err('auth');
      case 'league_assistant_learning_v1':return ok({items:[]});
      case 'league_contracts_view':return ok({admin:isAdmin(),history:[],offers:[],durations:[3,7,14],contracts:[],initial_setup:contractSetup(),...(contractSetup()?{season:getState().league.meta.seasonId,today:day(0)}:{})});
      case 'league_review_view':return ok({admin:isAdmin(),captain_team:isCaptain(),requests:[]});
      case 'league_stats_read': { const l=getState().league,sid=l.meta.seasonId;if(p.season_arg!==sid)return err('season unavailable');const teamId=n=>'synthetic-team-'+teams.indexOf(n);return ok({available:true,season:{id:sid,title:l.meta.seasonTitle,current:true,status:read('experience-status',l.meta.seasonStatus)},teams:squad.map(t=>({id:teamId(t.name),seasonId:sid,name:t.name,budget:null,initialBudget:null,initialPoints:null})),players:players.map(x=>({id:x.id,seasonId:sid,name:x.name,teamId:teamId(x.team),position:x.position,public:true})),fixtures:fixtures.map(f=>({...f,seasonId:sid,home:teamId(f.home),away:teamId(f.away),competition:'league',revision:0,official:f.status==='played'})),pointsRule:null,tieBreakers:[],cardsVisible:false,completeFixtureHistory:false,awardPositions:[],awards:[],honors:[],permissions:{manageAwards:false},asOf:new Date().toISOString()}); }
      case 'league_match_stats_public':{const f=fixtures.find(x=>x.id===p.fid);if(!f||f.status!=='played')return ok({});return ok({goals:[{team:'home',scorerLabel:'بازیکن نمونه ۱',assistStatus:'recorded',assistLabel:'بازیکن نمونه ۲'},{team:'home',scorerLabel:'بازیکن نمونه ۳',assistStatus:'none'},{team:'away',scorerLabel:'بازیکن نمونه ۴',assistStatus:'unknown'}],bestDefenderLabel:'بازیکن نمونه ۲',bestGoalkeeperLabel:'بازیکن نمونه ۳',bestPlayerLabel:'بازیکن نمونه ۱',...(isAdmin()?{cards:[{playerLabel:'بازیکن نمونه ۴',yellow:1,red:false}]}:{})})}
      case 'league_special_finals_v1_read':if(!specialPreview)return ok({ready:false,matches:[]});return ok({ready:false,matches:read('special-finals',[{kind:'cup-final',date:'2026-12-28',slot:3,home:teams[2],away:teams[0],status:'scheduled',revision:0},{kind:'supercup',date:'2026-12-28',slot:4,home:null,away:teams[1],status:'scheduled',revision:0}])});
      case 'league_special_final_edit_v1': {
        if(!isAdmin())return err('manager');const data=dispatch('league_special_finals_v1_read',{}).data;const m=data.matches.find(x=>x.kind===p.args.kind);if(!m||m.status!=='approved')return err('invalid match');
        const roster=players.filter(x=>[m.home,m.away].includes(x.team)).map(x=>({id:x.id,name:x.name,team:x.team===m.home?'home':'away'}));
        if(p.op==='read')return ok({roster,details:m.editorDetails||{},revision:m.revision});if(p.op!=='save'||p.args.expectedRevision!==m.revision)return err('revision conflict');
        const a=p.args,d=a.details||{},find=id=>roster.find(x=>x.id===id)?.name;
        const details={goals:(d.goals||[]).map(g=>({team:g.team,scorerLabel:find(g.scorer),assistLabel:find(g.assist),assistStatus:g.assist==='none'?'none':null})),...('cards'in d?{cards:d.cards.map(c=>({playerLabel:find(c.player),yellow:c.yellow,red:c.red}))}:{})};
        for(const k of ['bestDefender','bestGoalkeeper','bestPlayer'])if(d[k])details[k+'Label']=find(d[k]);
        Object.assign(m,{homeScore:a.homeScore,awayScore:a.awayScore,homePenalties:a.homePenalties??null,awayPenalties:a.awayPenalties??null,revision:m.revision+1,editorDetails:d,details,winner:a.homeScore>a.awayScore||a.homeScore===a.awayScore&&a.homePenalties>a.awayPenalties?m.home:m.away});if(m.kind==='cup-final')data.matches[1].home=m.winner;write('special-finals',data.matches);return ok(data);
      }
      case 'league_special_finals_v1_action':{if(!isAdmin())return err('manager');const data=dispatch('league_special_finals_v1_read',{}).data;const m=data.matches.find(x=>x.kind===p.args.kind);if(!m||m.status!=='scheduled'||!m.home)return err('invalid match');Object.assign(m,p.args,{status:'approved',winner:p.args.homeScore>p.args.awayScore||p.args.homeScore===p.args.awayScore&&p.args.homePenalties>p.args.awayPenalties?m.home:m.away});if(m.kind==='cup-final')data.matches[1].home=m.winner;write('special-finals',data.matches);return ok(data)}
      case 'league_referee_assignment_scores_v1':return isAdmin()?ok({currentAssignment:null,rows:[{id:'demo-referee',scoreApproved:90,assignmentCount:1}] }):err('manager required');
      case 'league_match_v2_list':return normalized&&p.sid===coreCurrent().id?ok(fixtures.map(f=>({...f,seasonId:p.sid,revision:0,competition:'league',status:f.status==='played'?'approved':f.status,official:f.status==='played'}))):err('preview normalized view only');
      case 'league_match_v2_standings':return normalized&&p.sid===coreCurrent().id?ok(squad.map((t,i)=>({teamId:t.name,points:t.points,rank:i+1,played:0,won:0,drawn:0,lost:0}))):err('preview normalized view only');
      case 'league_cup_v2_list':return ok([]);
      case 'league_match_roster_v2_view':{const f=fixtures.find(x=>x.id===p.fid),r=p.role_arg;if(!normalized||!f||!user()||r==='manager'&&!isAdmin()||r==='captain'&&(!isCaptain()||![f.home,f.away].includes(isCaptain()))||r==='referee'&&!refActive())return err('role required');const ts=r==='captain'?[isCaptain()]:[f.home,f.away];return ok({role:r,seasonId:coreCurrent().id,matchId:f.id,status:f.status,editable:false,teams:ts.map(t=>({teamId:t,status:'not-approved',lineup:[],...(r==='referee'?{}:{revision:0,roster:players.filter(x=>x.team===t).map(x=>({id:x.id,name:x.name,eligible:null,attendance:'unknown'}))})}))});}
      case 'league_season_core_view':return ok(!p.id_arg||p.id_arg===coreCurrent().id?coreCurrent():corePublic(coreRecords()[p.id_arg]));
      case 'league_season_core_catalog':return isAdmin()?ok({snapshotRevision:read('revision',1),current:coreCurrent(),seasons:Object.values(coreRecords()).map(x=>({id:x.id,title:x.title,status:x.status,revision:x.revision})),players:players.map(({id,name,team})=>({id,name,team}))}):err('manager required');
      case 'league_performance_baseline_status_v1':
      case 'league_performance_baseline_set_v1':{
        if(!isAdmin())return err('manager required');const records=coreRecords(),draft=records[p.sid],vals=read('performance-baseline',{});if(!draft||!['draft','ready'].includes(draft.status)||draft.revision!==p.expected_revision)return err('draft or revision changed','PT409');
        const playerIds=draft.teams.flatMap(t=>t.playerIds),legacy=getState().league.players;
        const baselineRows=playerIds.sort().map(pid=>{const old=legacy.find(x=>x.id===pid),price=String(old?.price??''),inherited=/^[1-6]$/.test(price),val=vals[p.sid+':'+pid];return {playerId:pid,tier:inherited?Number(price):val??null,source:inherited?'inherited':val!=null?'explicit':'missing'}});
        if(n==='league_performance_baseline_status_v1')return ok({seasonId:p.sid,revision:draft.revision,rows:baselineRows,missing:baselineRows.filter(x=>x.source==='missing').length});
        const target=baselineRows.find(x=>x.playerId===p.pid);if(!target||target.source==='inherited'||!Number.isInteger(p.tier_arg)||p.tier_arg<1||p.tier_arg>6)return err('invalid or inherited baseline','22023');
        vals[p.sid+':'+p.pid]=p.tier_arg;draft.revision++;write('performance-baseline',vals);write('core-records',records);return ok(true);
      }
      case 'league_season_core_action':return coreAct(op,args);
      case 'league_experience_notice_v1':{
        if(!user())return err('authentication required');const key='experience-notice:'+who(),saved=read(key,{settings:{enabled:true,review:true,contractDays:0,publicMode:'all',favorite:'',publicReadIds:[]},read:[]});const settings=saved.settings;
        const rows=[{id:'review:synthetic-'+who(),kind:'review',createdAt:'2026-12-01T00:00:00Z',read:saved.read.includes('review:synthetic-'+who())}];
        if(op==='settings'){if(typeof args.enabled!=='boolean'||typeof args.review!=='boolean'||![0,1,3,7].includes(args.contractDays))return err('invalid settings');saved.settings={...settings,enabled:args.enabled,review:args.review,contractDays:args.contractDays};write(key,saved)}
        else if(op==='public_settings'){if(args.mode&& !['all','favorite','off'].includes(args.mode)||args.favorite&&!teams.includes(args.favorite))return err('invalid setting');saved.settings={...settings,...(args.mode?{publicMode:args.mode}:{}),...(args.favorite!==undefined?{favorite:args.favorite}:{})};write(key,saved)}
        else if(op==='ack_public'){if(settings.publicMode!=='off'){saved.settings={...settings,publicReadIds:settings.publicMode==='all'?[1,2]:[2]};write(key,saved)}}
        else if(op==='ack'){if(!settings.enabled||!settings.review||!rows.some(x=>x.id===args.id))return err('event not available');saved.read=[...new Set([...saved.read,args.id])];write(key,saved)}
        else if(op!=='view')return err('invalid operation');return ok({settings:saved.settings,items:saved.settings.enabled&&saved.settings.review?rows.map(x=>({...x,read:saved.read.includes(x.id)})):[]});}
      case 'league_seasons_list':return ok({current:{title:getState().league.meta.seasonTitle,id:getState().league.meta.seasonId},archives:[],drafts:[]});
      case 'league_polls_view':return ok({admin:isAdmin(),can_vote:!!user(),polls:[]});
      case 'league_gallery_view':return ok({admin:isAdmin(),images:[]});
      case 'league_sport_records':return ok({current_season:'demo-season',records:[],transfers:[]});
      case 'league_notices':return ok([{id:1,kind:'result',home:teams[0],away:teams[1],created_at:'2026-12-01T00:00:00Z'},{id:2,kind:'notice',home:null,away:null,created_at:'2026-12-02T00:00:00Z'}]);case 'league_value_history':return ok([]);
      default:return err('عملیات خارج از محدوده شبیه‌سازی است؛ هیچ داده واقعی تغییر نکرد.');
    }
  }
  const promise=v=>{const p=Promise.resolve(v);p.abortSignal=()=>p;return p};
  const sdk={createClient:(url,key,options)=>options?.auth?.storageKey==='tfk-recovery-temporary'?(()=>{
    let recovered=null;
    return {auth:{verifyOtp:async args=>{
      if(!demoRecovery||args?.type!=='recovery'||args.token_hash!=='a'.repeat(56)||!read('recoveryIssued',false))return err('invalid or used synthetic token');
      write('recoveryIssued',false);recovered={id:'demo-recovery-player',email:'demo-player@league-player.example.com',email_confirmed_at:'2026-12-01',app_metadata:{league_player_alias:true}};return ok({user:recovered,session:{user:recovered,access_token:'synthetic-recovery-session'}})
    },updateUser:async attrs=>recovered&&typeof attrs.password==='string'?ok({user:recovered}):err('no recovery session'),signOut:async()=>{recovered=null;return {error:null}}}};
  })():({auth:{getUser:async()=>({data:{user:user()}}),getSession:async()=>({data:{session:session()}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signInWithPassword:async()=>({data:{session:session()},error:null}),signOut:async()=>{write('role','public');return {error:null}},resetPasswordForEmail:async()=>err('غیرفعال در پیش‌نمایش'),updateUser:async()=>err('غیرفعال در پیش‌نمایش')},rpc:(n,p)=>promise(dispatch(n,p)),storage:{from:()=>({createSignedUrl:async()=>err('preview only')})}})};
  window.supabase=sdk;
  // Refuse outbound network access even if a future runtime path calls fetch.
  const realFetch=window.fetch.bind(window);
  window.fetch=(resource,opts)=>{const u=new URL(resource instanceof Request?resource.url:resource,location.href);
    if(demoRecovery&&u.origin==='https://preview-backend.invalid'&&u.pathname==='/functions/v1/player-password-recovery'&&opts?.method==='POST'){
      let d;try{d=JSON.parse(opts.body)}catch{}
      if(role()!=='manager'||d?.player_id!=='demo-p1'||d.consent!==true)return Promise.resolve(new Response(JSON.stringify({error:'synthetic authorization required'}),{status:403}));
      write('recoveryIssued',true);return Promise.resolve(new Response(JSON.stringify({ok:true,code:'a'.repeat(56),player_name:'بازیکن نمونه ۱'}),{status:200,headers:{'Content-Type':'application/json'}}));
    }
    return u.origin===location.origin&&(!opts?.method||['GET','HEAD'].includes(opts.method.toUpperCase()))?realFetch(resource,opts):Promise.reject(Error('Isolated preview: network blocked'))};
  document.addEventListener('DOMContentLoaded',()=>{
    const banner=document.createElement('div');banner.id='isolated-preview-banner';banner.dir='rtl';banner.style.cssText='padding:8px 12px;background:#24466b;color:#fff;text-align:center;font:13px/1.5 Tahoma,Arial,sans-serif;position:relative;z-index:10000';banner.textContent='پیش‌نمایش خصوصی · داده ساختگی · ';
    const a=document.createElement('a');a.textContent='تغییر حساب آزمایشی';a.href='/preview-launch.html';a.target='_top';a.style.color='#fff';banner.append(a);document.body.prepend(banner);
  });
})();



