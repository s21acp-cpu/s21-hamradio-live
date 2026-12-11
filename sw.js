// V6: network-first navigation, offline shell only. Never cache API, operator data or external requests.
const CACHE='s21-hamradio-shell-v6.0.0';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('s21-hamradio')&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',e=>{let r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||r.mode!=='navigate'||!['/','/index.html'].includes(u.pathname))return;e.respondWith((async()=>{const c=await caches.open(CACHE);try{const res=await fetch(r,{cache:'no-store'});if(res.ok&&res.headers.get('Content-Type')?.includes('text/html'))await c.put('/index.html',res.clone());return res;}catch(err){return await c.match('/index.html')||new Response('Offline. Connect once to load S21 HamRadio Live.',{status:503,headers:{'Content-Type':'text/plain'}});}})());});
