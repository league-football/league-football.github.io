/* Network-only shell: no caching of credentials, private responses or old releases. */
const OFFLINE='<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>لیگ فوتبال</title><body style="background:#0b1720;color:#eef8f7;font:16px/1.8 Tahoma,Arial,sans-serif;padding:24px"><h1>اتصال اینترنت برقرار نیست</h1><p>برای دریافت آخرین اطلاعات رسمی لیگ، اتصال اینترنت را بررسی کنید. اطلاعات خصوصی آفلاین ذخیره نشده است.</p><button style="padding:14px" onclick="location.reload()">تلاش مجدد</button></body></html>';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 if(r.mode==='navigate'){event.respondWith(fetch(r,{cache:'no-store'}).catch(()=>new Response(OFFLINE,{status:503,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})));return}
 if(/^\/(?:league-(?:pro|expansion)\.(?:js|css)|manifest\.webmanifest|league-app-icon\.svg)$/.test(u.pathname))event.respondWith(fetch(r,{cache:'no-store'}));
});
