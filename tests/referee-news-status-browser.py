from pathlib import Path
import re, os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
s=(root/'index.html').read_text()
pin=re.search(r'<div class="news-ref-pin"[\s\S]*?</div>',s).group()
template=re.search(r'<template id="referee-news-template">[\s\S]*?</template>',s).group()
js=(root/'referee-news-status.js').read_text()
shell='<!doctype html><html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}.news-ref-pin{display:flex}</style><main><h1>اخبار لیگ</h1>'+pin+template+'<div id="newsList"><article id="other-news">خبر دیگری در آرشیو</article></div></main><script>'+js+'</script><script>window.clone=()=>{document.getElementById("referee-recruitment-news")?.remove();document.getElementById("newsList").append(document.getElementById("referee-news-template").content.firstElementChild.cloneNode(true));LeagueRefereeNews.render()};clone();window.calls=0;window.mode="closed";window.start=Date.now()-4000;window.end=Date.now()-2000; window.Mock={rpc:async name=>{if(name!=="league_referee_recruitment_status_v1")throw Error("unexpected");window.calls++;if(window.mode==="error")return {error:true};let now=Date.now();return {data:{recruitment_open:now>=window.start&&now<window.end,recruitment_opens_at:new Date(window.start).toISOString(),recruitment_closes_at:new Date(window.end).toISOString(),server_now:new Date(now).toISOString()}}}};</script>'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),headless=True,args=['--no-sandbox'])
 for width in [320,390,768,1440]:
  page=b.new_page(viewport={'width':width,'height':900})
  for mode in ['closed','open','future','failure','boundary']:
   page.set_content(shell);err=[];page.on('pageerror',lambda e:err.append(str(e)))
   assert not page.locator('.news-ref-pin').is_visible()
   assert not page.locator('.rr-cta').is_visible()
   page.evaluate("""mode=>{let now=Date.now();window.start=now+(mode==='future'?10000:-10000);window.end=now+(mode==='closed'?-1000:mode==='boundary'?1400:20000);window.mode=mode==='failure'?'error':mode;LeagueRefereeNews.mount(Mock)}""",mode)
   page.wait_for_function("window.calls>0")
   state=page.locator('[data-ref-recruit-status]')
   if mode in ['open','boundary']:
    state.get_by_text('مهلت ثبت‌نام تا',exact=False).wait_for()
    assert page.locator('.news-ref-pin').is_visible() and page.locator('.rr-cta').is_visible()
    page.evaluate('clone()')
    assert page.locator('.rr-cta').is_visible()
    if mode=='boundary':
     state.get_by_text('مهلت ثبت‌نام پایان یافته است.',exact=True).wait_for(timeout=5000)
     assert not page.locator('.news-ref-pin').is_visible() and not page.locator('.rr-cta').is_visible()
   else:
    msg={'closed':'مهلت ثبت‌نام پایان یافته است.','future':'ثبت‌نام هنوز آغاز نشده است','failure':'وضعیت ثبت‌نام در دسترس نیست.'}[mode]
    state.get_by_text(msg,exact=False).wait_for();assert not page.locator('.news-ref-pin').is_visible() and not page.locator('.rr-cta').is_visible()
   assert page.locator('#referee-recruitment-news').is_visible() and page.locator('#other-news').is_visible()
   assert not err,err
   page.close()
   page=b.new_page(viewport={'width':width,'height':900})
  page.close()
  print('PASS',width,'future, active, expired, failed, automatic expiry, retained history')
 b.close()
