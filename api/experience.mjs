// Same-origin relay: the Apps Script secret is never delivered to a browser.
const VERSION = '3.0.0';
const valid = event => event && typeof event === 'object' && !Array.isArray(event) &&
  typeof event.session_id === 'string' && /^EXP-[0-9a-f]{32}$/.test(event.session_id) &&
  Number.isSafeInteger(event.sequence) && event.sequence >= 1 && event.sequence <= 1000 &&
  event.event_id === `${event.session_id}-${event.sequence}` &&
  ['SESSION_START','ROUND_PASS','ROUND_FAIL','LANGUAGE_CHANGE','SESSION_ABANDON'].includes(event.event_type) &&
  (event.event_type === 'SESSION_START') === (event.sequence === 1) &&
  (['ROUND_PASS','ROUND_FAIL'].includes(event.event_type) ? [1,2,3].includes(event.round_number) : event.round_number === 0) &&
  ['easy','medium','hard'].includes(event.difficulty) && ['vi','en','ko','zh'].includes(event.language) &&
  event.game_version === VERSION && typeof event.event_at === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(event.event_at) &&
  Number.isFinite(Date.parse(event.event_at)) && Date.parse(event.event_at) >= Date.now()-30*864e5 && Date.parse(event.event_at) <= Date.now()+864e5;

const reply = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});

export default {async fetch(request) {
  const hook = process.env.EXPERIENCE_HOOK_URL;
  const secret = process.env.EXPERIENCE_HOOK_SECRET;
  const configured = typeof hook === 'string' && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(hook) && typeof secret === 'string' && secret.length>=32;
  if (!configured) return reply({ok:false,code:'HOOK_NOT_CONFIGURED'},503);
  // GET provides a read-only smoke check and never exposes the webhook URL or secret.
  if (request.method === 'GET') {
    try {
      const result = await fetch(hook,{signal:AbortSignal.timeout(15000)});
      const data = await result.json();
      return data.ok===true&&data.version===VERSION?reply({ok:true,code:'SERVICE_OK',version:VERSION}):reply({ok:false,code:'HOOK_UNAVAILABLE'},502);
    } catch { return reply({ok:false,code:'HOOK_UNAVAILABLE'},502); }
  }
  if (request.method !== 'POST') return reply({ok:false,code:'METHOD_NOT_ALLOWED'},405);
  // Normal browser POSTs must originate from this exact deployment. This is not bot authentication.
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply({ok:false,code:'ORIGIN_NOT_ALLOWED'},403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ok:false,code:'BAD_CONTENT_TYPE'},415);
  let body;
  try {
    const raw=await request.text();
    if(raw.length>32000) return reply({ok:false,code:'TOO_LARGE'},413);
    body=JSON.parse(raw);
  } catch {return reply({ok:false,code:'BAD_JSON'},400);}
  if(!Array.isArray(body?.events)||body.events.length<1||body.events.length>25||!body.events.every(valid)) return reply({ok:false,code:'INVALID_EVENTS'},400);
  // Whitelist fields; discard any unrequested passenger/device information.
  const events=body.events.map(({event_id,session_id,sequence,event_type,round_number,event_at,difficulty,language,game_version})=>({event_id,session_id,sequence,event_type,round_number,event_at,difficulty,language,game_version}));
  try {
    const result=await fetch(hook,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret,events}),redirect:'follow',signal:AbortSignal.timeout(22000)});
    if(!result.ok) return reply({ok:false,code:'HOOK_UNAVAILABLE'},502);
    const data=await result.json();
    const requested=new Set(events.map(e=>e.event_id));
    if(data.ok!==true||!Array.isArray(data.accepted_ids)||data.accepted_ids.some(id=>!requested.has(id))||new Set(data.accepted_ids).size!==requested.size) return reply({ok:false,code:'HOOK_NOT_ACKNOWLEDGED'},503);
    return reply({ok:true,accepted_ids:data.accepted_ids});
  } catch {return reply({ok:false,code:'HOOK_UNAVAILABLE'},502);}
}};
