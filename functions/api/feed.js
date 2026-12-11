// Fixed public feeds only. No station parameters, accounts or user logging.
const NOAA='https://services.swpc.noaa.gov/';
const feeds={
 rbn:['https://vailrerbn.com/api/v1/spots?limit=300',60,'application/json'],
 amsat:['https://status.amsat.org/api/v1/reports.php?hours=24&limit=300',300,'application/json'],
 oscar:[null,60,'application/json'],
 oscarstatus:['https://oscarwatch.org/api/v1/satellite-status',300,'application/json'],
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
  let [upstream,ttl,mime]=feeds[names[0]];
  const env=context.env||{};
  const headers={'User-Agent':'S21-HamRadio-Live/6.0 (+https://github.com/s21acp-cpu/s21-hamradio-live)','Accept':mime};
  if(names[0]==='oscar') {
    if(!env.OSCARWATCH_FEED_URL) return error(503,'OscarWatch: authorized read feed is not configured');
    try { const u=new URL(env.OSCARWATCH_FEED_URL); if(u.protocol!=='https:'||u.username||u.password) throw Error(); upstream=u.href; }catch(_) {return error(503,'OscarWatch: invalid administrator feed URL');}
    // Only forward an OscarWatch credential to the official OscarWatch origin.
    // An independently operated adapter must use its own authorization mechanism.
    if(env.OSCARWATCH_API_TOKEN && ['https://oscarwatch.org','https://www.oscarwatch.org'].includes(new URL(upstream).origin)) headers.Authorization='Bearer '+env.OSCARWATCH_API_TOKEN;
  }
  if(['contests','dx'].includes(names[0])) {
    if(env.AFU_API_KEY) headers['X-API-Key']=env.AFU_API_KEY;
  }
  // Cache only the public feed identified by type, never request headers or user data.
  const keyURL=new URL('/api/feed',url.origin);keyURL.searchParams.set('type',names[0]);
  const key=new Request(keyURL.toString(),{method:'GET'});
  const cache=globalThis.caches?.default;
  if(cache) {try {const hit=await cache.match(key);if(hit) return hit;}catch(_) {}}
  try {
    const response=await fetch(upstream,{headers,redirect:(headers.Authorization||headers['X-API-Key'])?'error':'follow',signal:AbortSignal.timeout(12000)});
    if(!response.ok) return error(502,(['contests','dx'].includes(names[0])&&[401,403].includes(response.status))?'Calendar provider requires an AFU_API_KEY configured in Cloudflare':'Provider unavailable (HTTP '+response.status+')');
    if(Number(response.headers.get('Content-Length'))>12000000) return error(502,'Provider feed too large');
    let body=await response.text();
    if(new TextEncoder().encode(body).length>12000000) return error(502,'Provider feed too large');
    if(mime==='application/json') {
      const d=JSON.parse(body);
      if(names[0]==='oscarstatus') {if(!d || !Array.isArray(d.satellites)) return error(502,'Unexpected OscarWatch satellite status response'); const status=v=>['on','off','telemetry_only'].includes(v)?v:null; const short=v=>typeof v==='string'?v.slice(0,120):null; body=JSON.stringify({server_time_utc:short(d.server_time_utc),window_hours:d.window_hours,history_hours:d.history_hours,satellites:d.satellites.filter(s=>s&&typeof s.name==='string'&&Array.isArray(s.modes)).slice(0,1000).map(s=>({name:short(s.name),modes:s.modes.filter(m=>m&&typeof m.type==='string').slice(0,50).map(m=>({type:short(m.type),status:status(m.status),report_count:Number.isFinite(m.report_count)?m.report_count:null,history:(Array.isArray(m.history)?m.history:[]).slice(-24).filter(Boolean).map(h=>({hour:short(h.hour),status:status(h.status),statuses:Array.isArray(h.statuses)?h.statuses.map(status).filter(Boolean):[]})),recent_reports:(Array.isArray(m.recent_reports)?m.recent_reports:[]).slice(0,50).filter(Boolean).map(r=>({observed_at:short(r.observed_at),source:short(r.source),source_label:short(r.source_label)}))}))}))});}
      if(names[0]==='oscar') {
        const a=Array.isArray(d)?d:(d.spots||d.reports||d.data);
        if(!Array.isArray(a)||a.some(r=>!r||typeof r.satellite!=='string'||typeof r.sender!=='string'||typeof r.receiver!=='string'||!r.timestamp))return error(502,'OscarWatch adapter must supply normalized read-only spot records');
        // Return only explicitly permitted public reception fields, not account/profile fields.
        body=JSON.stringify({spots:a.slice(0,500).map(r=>({satellite:r.satellite.slice(0,100),sender:r.sender.slice(0,32),receiver:r.receiver.slice(0,32),timestamp:String(r.timestamp).slice(0,40),sender_grid:typeof r.sender_grid==='string'?r.sender_grid.slice(0,8):null,receiver_grid:typeof r.receiver_grid==='string'?r.receiver_grid.slice(0,8):null,mode:typeof r.mode==='string'?r.mode.slice(0,16):null,snr:typeof r.snr==='number'&&Number.isFinite(r.snr)?r.snr:null}))});
      }
    }
    if(mime==='text/calendar'&&!body.includes('BEGIN:VCALENDAR')) return error(502,'Invalid calendar');
    if(mime==='application/javascript'&&(!body.trim()||/^\s*</.test(body))) return error(502,'Invalid orbital library');
    const credit=(response.headers.get('X-Quellen')||'').replace(/[^\x20-\x7E]/g,' ').slice(0,1000);
    const result=new Response(body,{headers:{'Content-Type':mime+'; charset=utf-8','Cache-Control':`public, max-age=${ttl}`,'X-Content-Type-Options':'nosniff','X-Source-Credit':credit}});
    if(cache) context.waitUntil(cache.put(key,result.clone()).catch(()=>{}));
    return result;
  }catch(_) {return error(502,'Provider temporarily unavailable');}
}
