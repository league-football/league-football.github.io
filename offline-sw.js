/* The Final Kick: same-origin offline shell; never cache API, auth or private responses. */
const CACHE='league-public-shell-v3-tfk-bi';
const CORE=['/','/index.html','/manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(async cache=>{for(const path of CORE){try{const response=await fetch(path,{cache:'reload'});if(response.ok)await cache.put(path,response)}catch{}}}).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('league-public-shell-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{const req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/auth/'))return;
if(req.mode==='navigate'){event.respondWith((async()=>{try{const r=await fetch(req);if(r.ok)await(await caches.open(CACHE)).put('/index.html',r.clone());return r}catch{return(await caches.match('/index.html'))||Response.error()}})());return}
if(!/\.(?:js|css|png|jpg|jpeg|webp|svg|ico|webmanifest|woff2?)$/i.test(url.pathname))return;
event.respondWith((async()=>{try{const r=await fetch(req);if(r.ok&&r.type==='basic')await(await caches.open(CACHE)).put(req,r.clone());return r}catch{return(await caches.match(req))||Response.error()}})())});
