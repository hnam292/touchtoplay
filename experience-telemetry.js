/* Anonymous, best-effort gameplay statistics. No passenger names, accounts or device ID. */
(() => {
  if (!/^https?:$/.test(location.protocol)) return;
  const VERSION='3.0.0', PREFIX='ttp-experience-v3:event:', MAX_AGE=29*864e5;
  const memory=new Map();
  let current=null, busy=false, retryAt=0, delay=1500, scheduled=null;
  function id() {
    const bytes=new Uint8Array(16); crypto.getRandomValues(bytes);
    return 'EXP-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  function put(event) {
    memory.set(event.event_id,event);
    try { localStorage.setItem(PREFIX+event.event_id,JSON.stringify(event)); } catch {}
  }
  function remove(eventId) {
    memory.delete(eventId);
    try { localStorage.removeItem(PREFIX+eventId); } catch {}
  }
  function pending() {
    const all=new Map(memory);
    try {
      for(let i=0;i<localStorage.length;i++) {
        const key=localStorage.key(i); if(!key?.startsWith(PREFIX))continue;
        try {const event=JSON.parse(localStorage.getItem(key)); if(event?.event_id)all.set(event.event_id,event);} catch {}
      }
    } catch {}
    for(const [key,event] of all) if(!Number.isFinite(Date.parse(event.event_at))||Date.now()-Date.parse(event.event_at)>MAX_AGE) {all.delete(key);remove(key);}
    return [...all.values()].sort((a,b)=>a.session_id.localeCompare(b.session_id)||a.sequence-b.sequence);
  }
  function schedule(wait=0) {
    if(scheduled!==null)clearTimeout(scheduled);
    scheduled=setTimeout(()=>{scheduled=null;void flush();},Math.max(wait,retryAt-Date.now(),0));
  }
  async function flush() {
    if(busy||!navigator.onLine)return;
    if(Date.now()<retryAt){schedule();return;}
    const events=pending().slice(0,25); if(!events.length)return;
    busy=true;
    try {
      const res=await fetch('/api/experience',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({events}),keepalive:true,signal:AbortSignal.timeout(27000)});
      const out=await res.json();
      if(!res.ok||out.ok!==true||!Array.isArray(out.accepted_ids))throw Error('not acknowledged');
      const acknowledged=new Set(out.accepted_ids);
      if(events.some(e=>!acknowledged.has(e.event_id)))throw Error('incomplete acknowledgement');
      events.forEach(e=>remove(e.event_id));
      delay=1500;retryAt=0;
    } catch { retryAt=Date.now()+delay;delay=Math.min(60000,delay*2); }
    finally {busy=false;if(pending().length)schedule();}
  }
  function event(type,round=0) {
    if(!current||current.closed||current.seq>=1000)return;
    const sequence=++current.seq;
    const data={event_id:current.id+'-'+sequence,session_id:current.id,sequence,event_type:type,round_number:round,event_at:new Date().toISOString(),difficulty:current.level,language:current.language,game_version:VERSION};
    put(data);schedule();
  }
  function abandon() {if(current&&!current.closed){event('SESSION_ABANDON');current.closed=true;}}
  window.ExperienceTelemetry={
    start(level,language){abandon();current={id:id(),seq:0,level,language,closed:false,passed:new Set()};event('SESSION_START');},
    round(round,passed){if(!current||current.closed||current.passed.has(round))return;event(passed?'ROUND_PASS':'ROUND_FAIL',round);if(passed)current.passed.add(round);if(current.passed.size===3)current.closed=true;},
    language(language){if(!current||current.closed||current.language===language)return;current.language=language;event('LANGUAGE_CHANGE');},
    abandon
  };
  window.addEventListener('online',()=>{retryAt=0;schedule();});
  window.addEventListener('pagehide',()=>{
    // A tab may be restored from bfcache; don't mark it abandoned simply because it was hidden.
    // Persist events first; beacon is only an extra chance to deliver, not an acknowledgement.
    const events=pending().slice(0,25);
    if(events.length) try {navigator.sendBeacon('/api/experience',new Blob([JSON.stringify({events})],{type:'application/json'}));} catch {}
  });
  window.addEventListener('pageshow',()=>schedule());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  schedule();
})();
