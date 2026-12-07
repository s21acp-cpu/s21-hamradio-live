// Fixed public feeds only. No station parameters, accounts or user logging.
const NOAA='https://services.swpc.noaa.gov/';
const feeds={
 spots:['https://www.spottedham.com/api/v1/spots?source=cluster,pota,sota&limit=200',60,'application/json'],
 geospots:['https://s50clx.si/api/v3/spots',120,'application/json'],
 contests:['https://afu.tools/api/v1/contests/feed.ics?aktivitaeten=1',3600,'text/calendar'],
 dx:['https://afu.tools/api/v1/dx/feed.ics',3600,'text/calendar'],
 kp:[NOAA+'products/noaa-planetary-k-index.json',300,'application/json'],
 flux:[NOAA+'products/summary/10cm-flux.json',300,'application/json'],
 scales:[NOAA+'products/noaa-scales.json',300,'application/json'],
 xray:[NOAA+'json/goes/primary/xrays-6-hour.json',300,'application/json'],
 flares:[NOAA+'json/goes/primary/xray-flares-latest.json',300,'application/json'],
 amateur:['https://celestrak.org/NORAD/elements/gp.php?GROUP=amateur&FORMAT=json',7200,'application/json'],
 satellites:['https://db.satnogs.org/api/tle/?format=json',7200,'application/json'],
 transmitters:['https://db.satnogs.org/api/transmitters/?format=json',21600,'application/json'],
 orbitlib:['https://cdn.jsdelivr.net/npm/satellite.js@6.0.1/dist/satellite.min.js',86400,'application/javascript']
};
// Cloudflare Pages Functions: /api/feed?type=<public feed>.
// No station information is accepted, forwarded or cached.
function error(status, message, extra={}) {
  return new Response(JSON.stringify({error:message}), {status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
}
export async function onRequest(context) {
  const {request}=context;
  if(request.method!=='GET') return error(405,'Method not allowed',{'Allow':'GET'});
  const url=new URL(request.url), names=url.searchParams.getAll('type');
  if(names.length!==1 || [...url.searchParams.keys()].some(k=>k!=='type') || !Object.hasOwn(feeds,names[0])) return error(400,'Unknown feed');
  const [upstream,ttl,mime]=feeds[names[0]];
  // Cache only the public feed identified by type, never request headers or user data.
  const keyURL=new URL('/api/feed',url.origin);keyURL.searchParams.set('type',names[0]);
  const key=new Request(keyURL.toString(),{method:'GET'});
  const cache=globalThis.caches?.default;
  if(cache) {try {const hit=await cache.match(key);if(hit) return hit;}catch(_) {}}
  try {
    const response=await fetch(upstream,{headers:{'User-Agent':'S21-HamRadio-Live/5.0','Accept':mime},signal:AbortSignal.timeout(12000)});
    if(!response.ok) return error(502,'Provider temporarily unavailable');
    if(Number(response.headers.get('Content-Length'))>12000000) return error(502,'Provider feed too large');
    const body=await response.text();
    if(new TextEncoder().encode(body).length>12000000) return error(502,'Provider feed too large');
    if(mime==='application/json') JSON.parse(body);
    if(mime==='text/calendar'&&!body.includes('BEGIN:VCALENDAR')) return error(502,'Invalid calendar');
    if(mime==='application/javascript'&&(!body.trim()||/^\s*</.test(body))) return error(502,'Invalid orbital library');
    const credit=(response.headers.get('X-Quellen')||'').replace(/[^\x20-\x7E]/g,' ').slice(0,1000);
    const result=new Response(body,{headers:{'Content-Type':mime+'; charset=utf-8','Cache-Control':`public, max-age=${ttl}`,'X-Content-Type-Options':'nosniff','X-Source-Credit':credit}});
    if(cache) context.waitUntil(cache.put(key,result.clone()).catch(()=>{}));
    return result;
  }catch(_) {return error(502,'Provider temporarily unavailable');}
}
