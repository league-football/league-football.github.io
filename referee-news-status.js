/* Public registration status. The server's existing recruitment window is authoritative. */
window.LeagueRefereeNews=(()=>{
  let api=null, snapshot=null, boundaryTimer=null, pollTimer=null, pending=null;
  const format=x=>new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'}).format(new Date(x));
  function current(){
    if(!snapshot)return {status:'unknown'};
    const now=snapshot.serverNow+Math.max(0,performance.now()-snapshot.started);
    if(now>=snapshot.end)return {...snapshot,status:'ended'};
    if(snapshot.open && now>=snapshot.start)return {...snapshot,status:'open'};
    return {...snapshot,status:'upcoming'};
  }
  function render(){
    const state=current(),open=state.status==='open';
    const pin=document.querySelector('.news-ref-pin');
    if(pin)pin.hidden=!open;
    document.querySelectorAll('[data-ref-recruit-action]').forEach(node=>node.hidden=!open);
    const el=document.querySelector('[data-ref-recruit-status]'),desc=document.querySelector('[data-ref-recruit-description]');
    if(el)el.textContent=state.status==='open'?'مهلت ثبت‌نام تا '+format(state.end)+' به وقت تهران':state.status==='ended'?'مهلت ثبت‌نام پایان یافته است.':state.status==='upcoming'?'ثبت‌نام هنوز آغاز نشده است؛ شروع: '+format(state.start)+' به وقت تهران':'وضعیت ثبت‌نام در دسترس نیست.';
    if(desc)desc.textContent=open?'برای قضاوت بی‌طرفانه و برگزاری بهتر مسابقات، به تیم داوری بپیوندید.':state.status==='ended'?'این اطلاعیه در آرشیو اخبار حفظ شده است؛ درخواست جدید پذیرفته نمی‌شود.':'اطلاعیه عضویت در تیم داوری و شرایط ثبت‌نام.';
  }
  function arm(){
    clearTimeout(boundaryTimer);if(!snapshot)return;
    const state=current(),at=state.status==='open'?snapshot.end:state.status==='upcoming'&&snapshot.serverNow<snapshot.start?snapshot.start:NaN;
    if(!Number.isFinite(at))return;
    const left=at-snapshot.serverNow-(performance.now()-snapshot.started);
    boundaryTimer=setTimeout(()=>{render();void refresh();},Math.min(2147483647,Math.max(100,Math.ceil(left))));
  }
  async function refresh(){
    if(!api||!navigator.onLine){snapshot=null;clearTimeout(boundaryTimer);render();return;}
    if(pending)return pending;
    const started=performance.now();
    const run=(async()=>{
      try{
        const {data,error}=await api.rpc('league_referee_recruitment_status_v1');
        if(error||!navigator.onLine)throw Error('schedule unavailable');
        const serverNow=Date.parse(data?.server_now),start=Date.parse(data?.recruitment_opens_at),end=Date.parse(data?.recruitment_closes_at),open=data?.recruitment_open;
        if(![serverNow,start,end].every(Number.isFinite)||start>=end||typeof open!=='boolean'||open!==(serverNow>=start&&serverNow<end))throw Error('invalid schedule');
        snapshot={serverNow,start,end,open,started};
      }catch{snapshot=null;}
      render();arm();
    })();
    pending=run;
    try{await run;}finally{if(pending===run)pending=null;}
  }
  function mount(client){
    if(api)return;api=client;
    void refresh();
    pollTimer=setInterval(()=>{if(!document.hidden){render();void refresh();}},15000);
    window.addEventListener('focus',()=>{render();void refresh();});
    window.addEventListener('online',()=>void refresh());
    window.addEventListener('offline',()=>{snapshot=null;clearTimeout(boundaryTimer);render();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();void refresh();}});
  }
  return {mount,render};
})();
