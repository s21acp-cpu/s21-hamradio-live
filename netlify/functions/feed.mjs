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
 satellites:['https://db.satnogs.org/api/tle/?format=json',7200,'application/json'],
 orbitlib:['https://cdn.jsdelivr.net/npm/satellite.js@5.0.0/dist/satellite.min.js',86400,'application/javascript']
};
const memory=new Map(), pending=new Map();
export default async (request)=>{
 const url=new URL(request.url), name=url.searchParams.get('type');
 if(request.method!=='GET'||!Object.hasOwn(feeds,name)||[...url.searchParams.keys()].some(k=>k!=='type'))return new Response('Unknown feed',{status:400});
 const [upstream,ttl,mime]=feeds[name];
 const send=(body,status=200,credit='')=>new Response(body,{status,headers:{'Content-Type':status===200?mime:'application/json','Cache-Control':status===200?'public, max-age=0, must-revalidate':'no-store','Netlify-CDN-Cache-Control':status===200?`public, durable, s-maxage=${ttl}, stale-while-revalidate=30`:'no-store','Netlify-Vary':'query=type','X-Content-Type-Options':'nosniff','X-Source-Credit':credit.replace(/[^\x20-\x7E]/g,' ').slice(0,1000)}});
 const cached=memory.get(name);if(cached&&Date.now()<cached.until)return send(cached.body,cached.status,cached.credit);
 if(!pending.has(name))pending.set(name,(async()=>{try{
 const response=await fetch(upstream,{headers:{'User-Agent':'S21-HamRadio-Live/3.0 (https://s21-hamradio-live.netlify.app/)','Accept':mime},signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error('Upstream HTTP '+response.status);
 const body=await response.text();if(body.length>12000000)throw new Error('Feed too large');
 if(mime==='application/json')JSON.parse(body);
 if(mime==='text/calendar'&&!body.includes('BEGIN:VCALENDAR'))throw new Error('Invalid calendar');
 return {body,status:200,credit:response.headers.get('X-Quellen')||'',until:Date.now()+ttl*1000};
 }catch(e){return {body:JSON.stringify({error:'Provider temporarily unavailable'}),status:502,until:Date.now()+60000};}})());
 try{const result=await pending.get(name);memory.set(name,result);return send(result.body,result.status,result.credit);}finally{pending.delete(name);}
};
