// Hourglass (work and hobby time tracker), Supabase edition.
// Data lives in Supabase (see schema.sql). This browser keeps a cached copy and an
// outbox of unsent changes, so the timer keeps working offline and catches up later.
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const DEV=LS.get('wh.dev')||(()=>{const d='web-'+uuid().slice(0,8);LS.set('wh.dev',d);return d})();
const DAY=86400000,MIN=60000;
const pad=n=>String(n).padStart(2,'0');
const dkey=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const sod=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
const addDays=(t,n)=>{const d=new Date(t);d.setDate(d.getDate()+n);return d.getTime()};
const hm=ms=>{const m=Math.round(ms/MIN);if(m<60)return m+'m';return Math.floor(m/60)+'h '+pad(m%60)+'m'};
const clk=ms=>{const s=Math.max(0,Math.floor(ms/1000));return Math.floor(s/3600)+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60)};
const tfmt=t=>new Date(t).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
const dfmt=(t,o)=>new Date(t).toLocaleDateString([],o||{weekday:'short',day:'numeric',month:'short'});
const iso=t=>new Date(t).toISOString();
const TZ=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Kolkata'}catch(e){return 'Asia/Kolkata'}})();

const DEFAULT_ACTS=[['Deep work','work'],['Meetings','work'],['Learning','work'],['Guitar','hobby'],['Reading','hobby']];
const LEG={work:{name:'Work',color:'#5cc29c',sort:0},hobby:{name:'Hobby',color:'#ee8fae',sort:1}};
const blank=()=>({cats:[],acts:[],ss:[],run:null,set:{auto:true,min:5},loaded:false,legacy:false});
// Pastel colours for categories: base, soft tint (timer card), play-button gradient, four calendar shades, readable text
const PAL=[
  {n:'Mint',c:'#5cc29c',s:'#d5f4e7',g:['#79dbb1','#3aa883'],l:['#d5f4e7','#9ee0c3','#5cc29c','#2a8f69'],t:'#2f9c74'},
  {n:'Blush',c:'#ee8fae',s:'#ffe1eb',g:['#f7b0c7','#df6f96'],l:['#ffe1eb','#f9bbd0','#ee8fae','#cf5580'],t:'#d9628a'},
  {n:'Lavender',c:'#9a8bf2',s:'#ebe6fd',g:['#a995f8','#7c69e4'],l:['#e4defc','#c3b8f7','#9a8bf2','#6c5bd8'],t:'#6c5bd8'},
  {n:'Sky',c:'#6cb6ec',s:'#ddeefc',g:['#8cc8f2','#4a96d6'],l:['#dcedfb','#aed4f5','#6cb6ec','#3b84c4'],t:'#3b84c4'},
  {n:'Peach',c:'#f5a46c',s:'#ffe7d6',g:['#f9bc8f','#e58447'],l:['#ffe7d6','#fcc8a2','#f5a46c','#d9773a'],t:'#d06d2f'},
  {n:'Butter',c:'#e9c44f',s:'#fbf1cc',g:['#f2d470','#d4a92a'],l:['#fbf1cc','#f5dd8c','#e9c44f','#c49a1d'],t:'#a8820f'},
  {n:'Sage',c:'#8fb996',s:'#e3efe4',g:['#a7cbad','#6f9f77'],l:['#e3efe4','#bfd9c3','#8fb996','#5f8d67'],t:'#5f8d67'},
  {n:'Lilac',c:'#d38fd6',s:'#f6e3f7',g:['#e0a9e2','#b96fbd'],l:['#f6e3f7','#e8bdea','#d38fd6','#a95aad'],t:'#a95aad'}];
function palOf(c){c=String(c||'#9a8bf2').toLowerCase();const p=PAL.find(x=>x.c===c);if(p)return p;
  const m=(w,o)=>`color-mix(in srgb,${c} ${w}%,${o})`;return {n:'Custom',c,s:m(25,'white'),g:[m(75,'white'),m(85,'black')],l:[m(25,'white'),m(55,'white'),c,m(72,'black')],t:m(72,'black')}}
const cvars=c=>{const p=palOf(c);return `--c:${p.c};--cs:${p.s};--g1:${p.g[0]};--g2:${p.g[1]};--c1:${p.l[0]};--c2:${p.l[1]};--c3:${p.l[2]};--c4:${p.l[3]};--ct:${p.t}`};
let S=blank(),sb=null,me=null,histDays=14,toastTimer=0,channel=null;

/* ---------- row <-> local shapes ---------- */
const legacyCats=()=>[['w','work'],['h','hobby']].map(([id,lk])=>({id,name:LEG[lk].name,color:LEG[lk].color,sort:LEG[lk].sort,gone:0,lk}));
// the category for an old-style row that only says work or hobby
const lkCat=k=>{k=k==='hobby'||k==='h'?'hobby':'work';return S.legacy?(k==='hobby'?'h':'w'):(S.cats.find(c=>c.lk===k)||{}).id||null};
const catFrom=r=>({id:r.id,name:r.name,color:r.color||'#9a8bf2',sort:r.sort_order||0,gone:r.archived?1:0,lk:r.legacy_kind||null});
const catRow=c=>({id:c.id,user_id:me.id,name:c.name,color:c.color,sort_order:c.sort||0,archived:!!c.gone,legacy_kind:c.lk||null});
const actFrom=r=>({id:r.id,name:r.name,cat:(!S.legacy&&r.category_id)||lkCat(r.kind),gone:r.archived?1:0,sort:r.sort_order||0,lg:r.legacy_id||null});
const sesFrom=r=>{const s={id:r.id,a:r.activity_id,s:Date.parse(r.started_at),e:Date.parse(r.ended_at),n:r.note||''};if(r.auto_stopped)s.auto=1;if(r.legacy_id)s.lg=r.legacy_id;return s};
const runFrom=r=>r?{a:r.activity_id,start:Date.parse(r.started_at),dev:r.device_id||'',note:r.note||'',paused:r.paused_at?Date.parse(r.paused_at):null,acc:+r.run_ms||0,carry:+r.carry_ms||0}:null;
function actRow(a){const r={id:a.id,user_id:me.id,name:a.name,kind:cat(a.cat).lk||null,archived:!!a.gone,sort_order:a.sort||0};
  if(S.legacy)r.kind=r.kind||'work';else r.category_id=a.cat;return r}
const sesRow=s=>({id:s.id,user_id:me.id,activity_id:s.a,started_at:iso(s.s),ended_at:iso(s.e),note:(s.n||'').slice(0,140),auto_stopped:!!s.auto});

/* ---------- cache and outbox (per signed-in person) ---------- */
const ck=()=>'wh.sb.cache.'+me.id, ok=()=>'wh.sb.outbox.'+me.id;
const cache=()=>LS.set(ck(),{cats:S.cats,legacy:S.legacy,acts:S.acts,ss:S.ss,run:S.run,set:S.set});
let outbox=[],flushing=false,retryT=0;
function enqueue(op){
  // a newer write replaces the last unsent write to the same row, keeping its place in line
  let i=-1;for(let j=outbox.length-1;j>=0;j--)if(outbox[j].table===op.table&&outbox[j].key===op.key){i=j;break}
  if(i>=0&&outbox[i].kind===op.kind&&!(i===0&&flushing))outbox[i]=op;else outbox.push(op);
  LS.set(ok(),outbox);cache();flush();
}
const upsert=(table,row,key)=>enqueue({kind:'up',table,row,key:key||row.id});
const remove=(table,col,val)=>enqueue({kind:'del',table,col,val,key:val});
async function flush(){
  if(flushing||!sb||!me)return;flushing=true;clearTimeout(retryT);
  try{
    while(outbox.length){
      setSync('wait','Saving…');
      const o=outbox[0];let res;
      try{
        res=o.kind==='up'?await sb.from(o.table).upsert(o.row,{onConflict:o.table==='timers'||o.table==='settings'?'user_id':'id'})
                         :await sb.from(o.table).delete().eq(o.col,o.val);
      }catch(e){res={error:{message:String(e),status:0}}}
      const err=res.error,status=res.status??err?.status??0;
      if(err&&(status===0||status>=500||status===401||status===408||status===429||/fetch|network/i.test(err.message||''))){
        setSync('bad','Offline. Changes are kept here and will sync.');retryT=setTimeout(flush,15000);return;
      }
      outbox.shift();LS.set(ok(),outbox);
      if(err){console.error(o,err);toast(/run_ms|carry_ms|paused_at/.test(err.message||'')?'Your database needs a one-time update for pause: run upgrade-pause.sql in Supabase, then reload.':/categor/.test(err.message||'')?'Your database needs a one-time update for categories: run upgrade-categories.sql in Supabase, then reload.':'A change could not be saved: '+(err.message||'error')+'. Reloading your data from the server.','OK',()=>{});pull()}
    }
    setSync('ok','Synced');
  }finally{flushing=false}
}
addEventListener('online',()=>{flush();pull()});

/* ---------- loading from the server ---------- */
let pulling=false,legacyWarned=false;
const noCatTable=e=>e.code==='42P01'||e.code==='PGRST205'||/categories/.test(e.message||'')&&/does not exist|schema cache|could not find/i.test(e.message||'');
async function pull(){
  if(!sb||!me||pulling)return;
  if(outbox.length){await flush();if(outbox.length)return}
  pulling=true;
  try{
    const [c,a,t,st]=await Promise.all([
      sb.from('categories').select('*').order('sort_order').order('created_at'),
      sb.from('activities').select('*').order('sort_order').order('created_at'),
      sb.from('timers').select('*').maybeSingle(),
      sb.from('settings').select('*').maybeSingle()]);
    for(const r of [a,t,st])if(r.error)throw r.error;
    const ss=[];for(let i=0;;i+=1000){
      const r=await sb.from('sessions').select('id,activity_id,started_at,ended_at,note,auto_stopped,legacy_id').order('started_at').range(i,i+999);
      if(r.error)throw r.error;ss.push(...r.data.map(sesFrom));if(r.data.length<1000)break}
    let legacy=false;if(c.error){if(noCatTable(c.error))legacy=true;else throw c.error}
    if(outbox.length)return; // something changed while we were loading; the next pull picks it up
    S.legacy=legacy;S.cats=legacy?legacyCats():c.data.map(catFrom);
    if(!legacy&&!S.cats.length){
      // First sign-in (or first time after the categories update for an account with no activities): add Work and Hobby.
      // The unique legacy_kind makes this safe when two tabs do it at once.
      const r=await sb.from('categories').upsert(['work','hobby'].map(lk=>catRow({id:uuid(),...LEG[lk],lk})),{onConflict:'user_id,legacy_kind',ignoreDuplicates:true});
      if(r.error)throw r.error;
      const again=await sb.from('categories').select('*').order('sort_order').order('created_at');if(again.error)throw again.error;
      S.cats=again.data.map(catFrom);
    }
    S.acts=a.data.map(actFrom);S.ss=ss;S.run=runFrom(t.data);
    if(legacy&&!legacyWarned){legacyWarned=true;toast('To add your own categories, run upgrade-categories.sql in Supabase once, then reload.','OK',()=>{})}
    if(st.data)S.set={auto:st.data.auto_stop,min:st.data.auto_stop_minutes};
    else upsert('settings',{user_id:me.id,auto_stop:S.set.auto,auto_stop_minutes:S.set.min,time_zone:TZ},me.id);
    if(!S.acts.length){
      // First sign-in: add the starter activities. Fixed legacy ids (the old tracker's a1..a5) make this safe
      // when two tabs or devices do it at once (e.g. the sign-in tab and the email-link tab), and let old backups match them.
      const r=await sb.from('activities').upsert(DEFAULT_ACTS.map(([name,k],i)=>({...actRow({id:uuid(),name,cat:lkCat(k),sort:i}),legacy_id:'a'+(i+1)})),{onConflict:'user_id,legacy_id',ignoreDuplicates:true});
      if(r.error)throw r.error;
      const again=await sb.from('activities').select('*').order('sort_order').order('created_at');if(again.error)throw again.error;
      S.acts=again.data.map(actFrom);
    }
    S.loaded=true;cache();setSync('ok','Synced');render();
  }catch(e){console.error(e);setSync('bad','Can’t reach the database. Showing what this browser last saw.')}
  finally{pulling=false}
}
function subscribe(){
  if(channel)sb.removeChannel(channel);
  const on=(table,fn)=>ch=>ch.on('postgres_changes',{event:'*',schema:'public',table},p=>{if(outbox.length)return;fn(p);cache();render()});
  let ch=sb.channel('wh-'+me.id);
  ch=on('sessions',p=>{const id=(p.new&&p.new.id)||(p.old&&p.old.id);S.ss=S.ss.filter(s=>s.id!==id);if(p.eventType!=='DELETE'&&p.new.user_id===me.id)S.ss.push(sesFrom(p.new))})(ch);
  ch=on('activities',p=>{if(p.eventType==='DELETE'){S.acts=S.acts.filter(a=>a.id!==p.old.id);return}if(p.new.user_id!==me.id)return;const x=actFrom(p.new),i=S.acts.findIndex(a=>a.id===x.id);if(i>=0)S.acts[i]=x;else S.acts.push(x)})(ch);
  ch=on('categories',p=>{if(S.legacy)return;if(p.eventType==='DELETE'){S.cats=S.cats.filter(c=>c.id!==p.old.id);return}if(p.new.user_id!==me.id)return;const x=catFrom(p.new),i=S.cats.findIndex(c=>c.id===x.id);if(i>=0)S.cats[i]=x;else S.cats.push(x)})(ch);
  ch=on('timers',p=>{if(p.eventType==='DELETE'){if(p.old.user_id===me.id)S.run=null;return}if(p.new.user_id===me.id)S.run=runFrom(p.new)})(ch);
  ch=on('settings',p=>{if(p.new&&p.new.user_id===me.id)S.set={auto:p.new.auto_stop,min:p.new.auto_stop_minutes}})(ch);
  let first=true;
  channel=ch.subscribe(status=>{if(status==='SUBSCRIBED'){if(!first)pull();first=false}});
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&me)pull()});

/* ---------- writes ---------- */
const saveAct=a=>upsert('activities',actRow(a));
const saveCat=c=>upsert('categories',catRow(c));
const saveSes=s=>upsert('sessions',sesRow(s));
const saveRun=()=>S.run?upsert('timers',{user_id:me.id,activity_id:S.run.a,started_at:iso(S.run.start),note:(S.run.note||'').slice(0,140),device_id:S.run.dev,paused_at:S.run.paused?iso(S.run.paused):null,run_ms:Math.round(S.run.acc||0),carry_ms:Math.round(S.run.carry||0)},me.id):remove('timers','user_id',me.id);
const saveSet=()=>upsert('settings',{user_id:me.id,auto_stop:S.set.auto,auto_stop_minutes:S.set.min,time_zone:TZ},me.id);

/* ---------- model ---------- */
const act=id=>S.acts.find(a=>a.id===id)||{id,name:'Removed activity',cat:null};
const cat=id=>S.cats.find(c=>c.id===id)||{id,name:'Other',color:'#9a8bf2',sort:999,gone:1};
const catOf=aid=>cat(act(aid).cat);
const bySort=(a,b)=>(a.gone?1:0)-(b.gone?1:0)||a.sort-b.sort;
const liveCats=()=>S.cats.filter(c=>!c.gone).sort(bySort);
const catKeys=v=>Object.keys(v).filter(k=>k!=='t'&&v[k]>0).sort((a,b)=>bySort(cat(a),cat(b)));
const allSessions=()=>S.ss;
function addSession(s){S.ss.push(s);saveSes(s)}
function removeSession(id){const i=S.ss.findIndex(s=>s.id===id);if(i<0)return;const [s]=S.ss.splice(i,1);remove('sessions','id',id);return s}
// A run is one stretch on one activity. Play starts or resumes it, Pause saves the part worked so far
// as a session (paused time never counts), Stop saves the last part and ends the run.
// Timer row: started_at = start of the current part, paused_at = set while paused,
// run_ms = time already saved in this run, carry_ms = a part under a minute kept until resume.
let sel=LS.get('wh.sel');
const noteNow=r=>($('note').value.trim()||r.note||'').slice(0,140);
const elapsed=r=>r?(r.acc||0)+(r.paused?(r.carry||0):Date.now()-r.start):0;
function newRun(aid,now){S.run={a:aid,start:now,dev:DEV,note:$('note').value.trim(),paused:null,acc:0,carry:0};beat(now)}
function play(){
  const now=Date.now(),r=S.run,want=sel&&S.acts.some(a=>a.id===sel&&!a.gone)?sel:r?.a;
  if(!want){toast('Pick an activity first, then press play.','OK',()=>{});return}
  if(!r)newRun(want,now);
  else if(r.a!==want){stop(now,'switch');newRun(want,now)}
  else if(r.paused){r.start=now-(r.carry||0);r.carry=0;r.paused=null;r.dev=DEV;beat(now)}
  else return;
  pomoOnPlay(now);saveRun();render()}
function pause(){
  const r=S.run;if(!r||r.paused)return;const now=Date.now(),seg=now-r.start;
  if(seg>=MIN){addSession({id:uuid(),a:r.a,s:r.start,e:now,n:noteNow(r)});r.acc=(r.acc||0)+seg;r.carry=0}else r.carry=seg;
  r.paused=now;r.note=noteNow(r);pomoOnPause(now);saveRun();render()}
function stop(end,why){const r=S.run;if(!r)return null;S.run=null;let s=null;
  if(!r.paused&&end-r.start>=MIN){s={id:uuid(),a:r.a,s:r.start,e:end,n:noteNow(r)};if(why==='sleep')s.auto=1;addSession(s)}
  if(why!=='switch'){$('note').value='';P=null;saveP()}saveRun();render();return s}

/* ---------- auto-stop: heartbeat + gap detection ---------- */
function beat(t){if(S.run&&!S.run.paused&&S.run.dev===DEV)LS.set('wh.beat',{s:S.run.start,t:t||Date.now()})}
function check(){
  const r=S.run;if(!r||r.paused||r.dev!==DEV)return;const now=Date.now();const b=LS.get('wh.beat');
  if(!b||b.s!==r.start){beat(now);return}
  const gap=now-b.t;
  if(S.set.auto&&gap>S.set.min*MIN){
    const s=stop(Math.max(b.t,r.start),'sleep');
    toast('Timer stopped at '+tfmt(Math.max(b.t,r.start))+'. Your laptop was asleep or this page was closed for '+hm(gap)+'.','I was still working',()=>{if(s)removeSession(s.id);S.run={...r,dev:DEV};beat();saveRun();render()});
  }else if(gap>5000)beat(now);
}
try{const w=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),5000)'],{type:'text/javascript'})));w.onmessage=()=>{if(me){check();pomoTick()}}}catch(e){}
setInterval(()=>{if(me){check();pomoTick();tick()}},1000);
['pageshow','focus','resume'].forEach(ev=>addEventListener(ev,()=>{if(me){check();render()}}));
document.addEventListener('visibilitychange',()=>{if(me){check();render()}});
['pagehide','freeze','blur'].forEach(ev=>addEventListener(ev,()=>{if(S.run&&!S.run.paused&&S.run.dev===DEV){const b=LS.get('wh.beat');if(b&&b.s===S.run.start&&Date.now()-b.t<=S.set.min*MIN)beat()}}));

/* ---------- derived numbers ---------- */
// per day: t = total, and one entry per category id
function perDay(){const m={};const add=(a,s,e)=>{const k=act(a).cat;let t=s;while(t<e){const nd=addDays(sod(t),1);const seg=Math.min(e,nd)-t;const v=m[dkey(t)]=m[dkey(t)]||{t:0};v[k]=(v[k]||0)+seg;v.t+=seg;t=nd}};
  allSessions().forEach(x=>add(x.a,x.s,x.e));if(S.run&&!S.run.paused)add(S.run.a,S.run.start,Date.now());return m}
function streak(m,k){let t=sod(Date.now());if(!(m[dkey(t)]?.[k]>0))t=addDays(t,-1);let n=0;while(m[dkey(t)]?.[k]>0){n++;t=addDays(t,-1)}return n}
function sumRange(m,from,to,k='t'){const r={ms:0,d:0};for(let t=from;t<to;t=addDays(t,1)){const x=m[dkey(t)]?.[k]||0;r.ms+=x;if(x>0)r.d++}return r}

/* ---------- render ---------- */
function tick(){
  const r=S.run;const el=elapsed(r),pl=pomoLeft();
  $('clock').textContent=pl!=null?mmss(pl):clk(el);
  if(pl!=null)$('pomoWorked').textContent='Worked '+clk(el)+' this session';
  document.title=r?(pl!=null?(P.phase==='break'?'Break ':'Focus ')+mmss(pl):(r.paused?'Paused ':'')+clk(el))+' '+act(r.a).name:'Hourglass';
  const m=perDay(),t=m[dkey(Date.now())]||{t:0};
  // the first two categories always show; others once they have time today
  const show=liveCats().filter((c,i)=>i<2||t[c.id]>0);catKeys(t).forEach(k=>{if(!show.some(c=>c.id===k))show.push(cat(k))});
  $('today').innerHTML=show.map(c=>`<div class="fig1" style="${cvars(c.color)}"><b class="kc">${hm(t[c.id]||0)}</b><span>${esc(c.name.toLowerCase())} today</span></div>`).join('');
  if(Date.now()%60000<1000)renderSlow();
}
function render(){
  if(!me)return;
  const r=S.run;const a=r&&act(r.a);
  if(sel&&!S.acts.some(x=>x.id===sel&&!x.gone))sel=null;
  if(!sel&&r)sel=r.a;
  const sa=sel&&act(sel),running=r&&!r.paused,same=r&&sel===r.a;
  const bc=r&&catOf(r.a);
  $('band').className='band'+(r?' tint':'')+(r&&r.paused?' paused':'');$('band').style.cssText=r?cvars(bc.color):'';
  const brk=P&&P.phase==='break'&&r;
  $('nowLabel').textContent=brk?(P.big?'Long break':'Short break')+'. '+act(r.a).name+' carries on after it.':r?(r.paused?'Paused: ':'')+bc.name+' · '+a.name+(r.dev!==DEV?' (on another device)':'')+(r.paused?'':', since '+tfmt(r.start))+(!same?'. Press play to switch to '+sa.name+'.':'')
    :sa?sa.name+' selected. Press play to start.':S.loaded||S.acts.length?'Pick an activity, then press play.':'Loading your history…';
  $('clock').classList.toggle('paused',!!(r&&r.paused));
  $('pausedTag').hidden=!(r&&r.paused)||!!brk;
  renderPomo(r,brk);
  const pb=$('playBtn'),showPause=running&&same;
  pb.innerHTML=showPause?ICON.pause:ICON.play;pb.setAttribute('aria-label',showPause?'Pause':brk&&same?'Skip break':r&&!same?'Switch to '+(sa?sa.name:'activity'):r?'Resume':'Start');
  pb.title=pb.getAttribute('aria-label');
  pb.disabled=!sa&&!r;{const cc=showPause||(r&&same)?bc:sa?cat(sa.cat):null;$('ctrls').style.cssText=cc?cvars(cc.color):''}
  $('stopBtn').closest('.cwrap').hidden=!r;
  syncMusic();
  if(r&&document.activeElement!==$('note')&&!$('note').value)$('note').value=r.note||'';
  {const al=$('autoLine'),rr=S.run;al.textContent='ⓘ Auto-stop '+(S.set.auto?S.set.min+' min':'off');
   al.dataset.tip=!S.set.auto?'Auto-stop is off. Turn it on in Settings.':rr&&rr.dev!==DEV?'Auto-stop is watched by the device that started this timer.':'If the laptop sleeps or this page is closed for over '+S.set.min+' minutes, the session ends when it went to sleep. Change it in Settings.'}
  const vis=S.acts.filter(x=>!x.gone);
  $('picks').innerHTML=liveCats().map(c=>{const list=vis.filter(x=>x.cat===c.id).sort(bySort);if(!list.length)return '';
    return `<div class="pgrp" style="${cvars(c.color)}"><h3>${esc(c.name)}</h3><div class="chips">${list.map(x=>`<button class="chip${sel===x.id?' sel':''}${r&&r.a===x.id?(r.paused?' psd':' on'):''}" data-start="${esc(x.id)}" aria-pressed="${sel===x.id}"><i></i>${esc(x.name)}</button>`).join('')}</div></div>`}).join('')
    ||`<p class="small">No activities yet. <a href="#/settings">Add some in Settings</a>.</p>`;
  renderActs();
  $('autoOn').checked=S.set.auto;$('autoMin').value=String(S.set.min);
  tick();renderSlow();
}
function renderSlow(){
  const m=perDay(),now=Date.now(),today=sod(now);
  const dow=(new Date(today).getDay()+6)%7;
  renderCal(m,today);
  const rows=[];let mx=0;for(let i=6;i>=0;i--){const t=addDays(today,-i);const v=m[dkey(t)]||{t:0};mx=Math.max(mx,v.t);rows.push([t,v])}
  mx=Math.max(mx,3600000);
  $('bars').innerHTML=rows.map(([t,v])=>`<span class="lab">${i18(t,today)}</span><span class="tr">${catKeys(v).map(k=>`<span style="width:${v[k]/mx*100}%;background:${palOf(cat(k).color).c}" title="${esc(cat(k).name+' '+hm(v[k]))}"></span>`).join('')}</span><span class="v">${v.t?hm(v.t):'–'}</span>`).join('');
  const wkFrom=addDays(today,-dow),mon=new Date(today);mon.setDate(1);const moFrom=mon.getTime(),end=addDays(today,1);
  const dim=new Date(today).getDate(),mo=sumRange(m,moFrom,end);
  // one card per category: this week, this month, streak
  const cs=liveCats().map(c=>{const w=sumRange(m,wkFrom,end,c.id),x=sumRange(m,moFrom,end,c.id);
    return `<div class="st cst" style="${cvars(c.color)}"><span class="cn"><i></i>${esc(c.name)}</span><div class="cf"><div><b>${hm(w.ms)}</b><span>this week</span></div><div><b>${hm(x.ms)}</b><span>this month</span></div><div><b>${days(streak(m,c.id))}</b><span>streak</span></div></div></div>`}).join('');
  const st=[[mo.d+' of '+dim,'active days this month'],[days(streak(m,'t')),'streak, any activity'],[hm(mo.ms),'logged this month'],[hm(mo.d?mo.ms/mo.d:0),'average on an active day']];
  $('stats').innerHTML=cs+st.map(([b,s])=>`<div class="st"><b>${esc(b)}</b><span>${s}</span></div>`).join('');
  renderHist();
}
/* ---------- month calendar (one square per day, shaded by hours) ---------- */
let hmode=LS.get('wh.hmode')||'a';
// the calendar shows all time ('a') or one category; older saved choices were 'w' and 'h'
const calMode=()=>{if(hmode==='w'||hmode==='h')hmode=lkCat(hmode)||'a';return hmode!=='a'&&liveCats().some(c=>c.id===hmode)?hmode:'a'};
const nowYM=()=>{const d=new Date();return {y:d.getFullYear(),m:d.getMonth()}};
let cm=nowYM(),py=cm.y;
const LEVELS=[1,3,5].map(h=>h*3600000); // under 1h, 1-3h, 3-5h, over 5h
const level=ms=>ms<=0?0:ms<=LEVELS[0]?1:ms<=LEVELS[1]?2:ms<=LEVELS[2]?3:4;
const short=ms=>{const m=Math.round(ms/MIN);return m<60?m+'m':(m/60).toFixed(m<600?1:0).replace(/\.0$/,'')+'h'};
const mname=(y,m,o)=>new Date(y,m,1).toLocaleDateString([],o||{month:'long',year:'numeric'});
const isFutureYM=(y,m)=>{const n=nowYM();return y>n.y||(y===n.y&&m>n.m)};
function renderCal(m,today){
  const {y,m:mo}=cm,first=new Date(y,mo,1).getTime(),nd=new Date(y,mo+1,0).getDate(),mode=calMode(),one=mode!=='a'&&cat(mode);
  const lead=(new Date(first).getDay()+6)%7;
  let html='<span class="d x"></span>'.repeat(lead);const tot={},dn={};
  for(let i=0;i<nd;i++){
    const t=new Date(y,mo,i+1).getTime(),n=i+1;
    if(t>today){html+=`<span class="d f"><b>${n}</b></span>`;continue}
    const v=m[dkey(t)]||{t:0};for(const k of catKeys(v)){tot[k]=(tot[k]||0)+v[k];dn[k]=(dn[k]||0)+1}
    const val=one?v[mode]||0:v.t;
    const when=dfmt(t,{weekday:'short',day:'numeric',month:'short'});
    const tip=one?(val?hm(val)+' '+one.name:'No '+one.name+' time')+' on '+when:
      (v.t?catKeys(v).map(k=>hm(v[k])+' '+cat(k).name).join(', '):'Nothing logged')+' on '+when;
    html+=`<span class="d l${level(val)}${t===today?' t':''}" data-tip="${esc(tip)}"><b>${n}</b>${val?`<small>${short(val)}</small>`:''}</span>`}
  const box=$('hm');box.innerHTML=html;
  $('mTitle').firstChild.textContent=mname(y,mo);
  $('mNext').disabled=isFutureYM(mo===11?y+1:y,(mo+1)%12);
  const ks=one?[mode]:Object.keys(tot).sort((a,b)=>bySort(cat(a),cat(b)));
  $('calSum').textContent=one&&!tot[mode]?'No '+one.name+' time this month':!ks.length?'Nothing logged this month':ks.map(k=>`${hm(tot[k])} ${cat(k).name} on ${days(dn[k])}`).join(', ');
  $('calScale').innerHTML=[0,1,2,3,4].map(l=>`<i class="l${l}"></i>`).join('');
  $('calNote').textContent=(one?one.name:'All')+' hours. Shades: under 1h, 1–3h, 3–5h, over 5h.';
  const card=document.querySelector('.calcard');card.style.cssText=one?cvars(one.color):'';
  $('calSeg').innerHTML=[{id:'a',name:'All'},...liveCats()].map(c=>`<button data-hmode="${esc(c.id)}" aria-pressed="${c.id===mode}"${c.color?` style="${cvars(c.color)}"`:''}>${c.color?'<i></i>':''}${esc(c.name)}</button>`).join('');
}
function goMonth(y,m){const d=new Date(y,m,1);if(isFutureYM(d.getFullYear(),d.getMonth()))return;cm={y:d.getFullYear(),m:d.getMonth()};closePicker();tipEl.hidden=true;renderSlow()}
$('mPrev').onclick=()=>goMonth(cm.y,cm.m-1);
$('mNext').onclick=()=>goMonth(cm.y,cm.m+1);
function drawPicker(){$('pyLabel').textContent=py;$('pyNext').disabled=py>=nowYM().y;
  $('pm').innerHTML=[...Array(12).keys()].map(i=>`<button data-pm="${i}" class="${py===cm.y&&i===cm.m?'on':''}"${isFutureYM(py,i)?' disabled':''}>${mname(py,i,{month:'short'})}</button>`).join('')}
function closePicker(){$('picker').hidden=true;$('mTitle').setAttribute('aria-expanded','false')}
$('mTitle').onclick=e=>{e.stopPropagation();if(!$('picker').hidden){closePicker();return}py=cm.y;drawPicker();$('picker').hidden=false;$('mTitle').setAttribute('aria-expanded','true')};
$('pyPrev').onclick=e=>{e.stopPropagation();py--;drawPicker()};
$('pyNext').onclick=e=>{e.stopPropagation();if(py<nowYM().y){py++;drawPicker()}};
$('pm').onclick=e=>{e.stopPropagation();const b=e.target.closest('[data-pm]');if(b&&!b.disabled)goMonth(py,+b.dataset.pm)};
document.addEventListener('click',e=>{if(!$('picker').hidden&&!e.target.closest('#picker'))closePicker()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('picker').hidden){closePicker();$('mTitle').focus()}});
$('calSeg').addEventListener('click',e=>{const b=e.target.closest('[data-hmode]');if(!b)return;hmode=b.dataset.hmode;LS.set('wh.hmode',hmode);renderSlow()});
const tipEl=$('tip');
function showTip(el){const r=el.getBoundingClientRect();tipEl.textContent=el.dataset.tip;tipEl.hidden=false;
  const w=tipEl.offsetWidth/2;tipEl.style.left=Math.min(innerWidth-w-6,Math.max(w+6,r.left+r.width/2))+'px';tipEl.style.top=r.top+'px'}
$('hm').addEventListener('mouseover',e=>{const d=e.target.closest('.d[data-tip]');if(d)showTip(d)});
$('hm').addEventListener('click',e=>{const d=e.target.closest('.d[data-tip]');if(d)showTip(d)});
$('hm').addEventListener('mouseleave',()=>tipEl.hidden=true);
addEventListener('scroll',()=>tipEl.hidden=true,{passive:true});
for(const ev of ['mouseover','focusin','click'])document.addEventListener(ev,e=>{const el=e.target.closest&&e.target.closest('.ainfo');if(el)showTip(el)});
for(const ev of ['mouseout','focusout'])document.addEventListener(ev,e=>{if(e.target.closest&&e.target.closest('.ainfo'))tipEl.hidden=true});


/* ---------- sounds (made with Web Audio, no files) ---------- */
let AC=null,soundOn=LS.get('wh.sound')!==false;
function unlockAudio(){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}}
function notes(list,{type='sine',dur=.35,vol=.16}={}){
  if(!soundOn)return;unlockAudio();if(!AC)return;const t0=AC.currentTime+.01;
  for(const [f,at] of list){const o=AC.createOscillator(),o2=AC.createOscillator(),g=AC.createGain();
    o.type=type;o.frequency.value=f;o2.type='sine';o2.frequency.value=f*2;const g2=AC.createGain();g2.gain.value=.18;
    g.gain.setValueAtTime(0,t0+at);g.gain.linearRampToValueAtTime(vol,t0+at+.012);g.gain.exponentialRampToValueAtTime(.0001,t0+at+dur);
    o.connect(g);o2.connect(g2);g2.connect(g);g.connect(AC.destination);o.start(t0+at);o2.start(t0+at);o.stop(t0+at+dur+.05);o2.stop(t0+at+dur+.05)}}
const SFX={play:()=>notes([[523.25,0],[783.99,.08]],{dur:.32}),
  pause:()=>notes([[659.25,0],[493.88,.08]],{dur:.3}),
  stop:()=>notes([[392,0],[261.63,.09]],{type:'triangle',dur:.42,vol:.2}),
  chime:()=>notes([[659.25,0],[830.61,.22],[987.77,.44],[1318.5,.66]],{type:'triangle',dur:1.2,vol:.17})};
const sfx=k=>{try{SFX[k]()}catch(e){}};
function drawSound(){$('setSound').checked=soundOn;const b=$('soundBtn');b.setAttribute('aria-pressed',String(soundOn));b.title=soundOn?'Sounds on':'Sounds off';
  b.innerHTML=(soundOn?'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>':'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>')+(soundOn?'Sounds':'Muted')}
$('soundBtn').onclick=()=>{soundOn=!soundOn;LS.set('wh.sound',soundOn);drawSound();if(soundOn)sfx('play')};
drawSound();
$('setSound').onchange=()=>{soundOn=$('setSound').checked;LS.set('wh.sound',soundOn);drawSound();if(soundOn)sfx('play')};

/* ---------- Pomodoro: focus / break phases on top of play-pause ---------- */
// Breaks pause the run, so break time is never counted. Phase state lives on the device running the timer.
const PS=Object.assign({on:false,focus:25,short:5,long:15,every:4},LS.get('wh.pomo'));
let P=LS.get('wh.pomoState');
const saveP=()=>LS.set('wh.pomoState',P),savePS=()=>LS.set('wh.pomo',PS);
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+pad(s%60)};
const mine=()=>S.run&&S.run.dev===DEV;
function pomoLeft(){if(!PS.on||!P||!mine())return null;return P.endsAt?P.endsAt-Date.now():P.left??PS.focus*MIN}
function pomoOnPlay(now){
  if(!PS.on)return;
  if(!P||P.phase==='break')P={phase:'focus',done:P?.done||0,endsAt:now+PS.focus*MIN};
  else if(!P.endsAt)P={...P,endsAt:now+(P.left??PS.focus*MIN),left:null};
  saveP()}
function pomoOnPause(now){if(P&&P.phase==='focus'&&P.endsAt){P.left=Math.max(0,P.endsAt-now);P.endsAt=null;saveP()}}
function notifyMe(title,body){
  try{if(document.hidden&&'Notification' in window&&Notification.permission==='granted'){new Notification(title,{body,icon:'icon.svg',silent:true});return}}catch(e){}
  toast(title+'. '+body,'OK',()=>{})}
function pomoTick(){
  if(!PS.on||!P)return;
  if(!S.run){P=null;saveP();return}
  if(!mine())return;
  const now=Date.now(),r=S.run;
  // keep in step if the timer was paused or resumed on another device
  if(P.phase==='focus'&&r.paused&&P.endsAt)pomoOnPause(now);
  if(P.phase==='focus'&&!r.paused&&!P.endsAt){P.endsAt=now+(P.left??PS.focus*MIN);P.left=null;saveP()}
  if(!P.endsAt||now<P.endsAt)return;
  if(P.phase==='focus'){
    const done=(P.done||0)+1,big=done%PS.every===0,len=(big?PS.long:PS.short)*MIN;
    pause();P={phase:'break',done,big,endsAt:now+len};saveP();sfx('chime');
    notifyMe('Focus round done',`Time for a ${big?PS.long:PS.short}-minute ${big?'long ':''}break.`);render();
  }else{
    const late=now-P.endsAt;sfx('chime');
    if(late>Math.max(2,S.set.min)*MIN){P={phase:'focus',done:P.done,endsAt:null,left:PS.focus*MIN};saveP();notifyMe('Break is over','Press play when you’re back.');render();return}
    P={phase:'focus',done:P.done,endsAt:null,left:null};saveP();sel=r.a;play();
    notifyMe('Break over',`Back to ${act(r.a).name}.`);
  }
}
function renderPomo(r,brk){
  const on=PS.on;$('pomoBtn').setAttribute('aria-pressed',String(on));
  const show=on&&r&&mine()&&P;$('pomoLine').hidden=!show;
  if(show){const d=(P.done||0)%PS.every,round=P.phase==='break'?(d||PS.every):d+1;
    $('pomoDots').innerHTML=[...Array(PS.every)].map((_,i)=>`<i class="${i<d||(P.phase==='break'&&d===0)?'done':i===round-1&&P.phase==='focus'?'now':''}"></i>`).join('');
    $('pomoPhase').textContent=brk?(P.big?'Long break':'Short break'):'Focus · round '+round+' of '+PS.every}
  $('band').classList.toggle('brk',!!brk);$('clock').classList.toggle('paused',!!(r&&r.paused&&!brk));
}
$('pomoBtn').onclick=async()=>{PS.on=!PS.on;savePS();
  if(PS.on){if(S.run&&!S.run.paused&&mine()){P={phase:'focus',done:0,endsAt:Date.now()+PS.focus*MIN};saveP()}
    try{if('Notification' in window&&Notification.permission==='default')await Notification.requestPermission()}catch(e){}}
  else{P=null;saveP()}
  render();tick()};
for(const k of ['focus','short','long','every']){const el=$('p_'+k);el.value=PS[k];el.onchange=()=>{const v=Math.round(+el.value);if(v>0){PS[k]=v;savePS();render();tick()}else el.value=PS[k]}}

/* ---------- lofi music (YouTube player that follows the timer) ---------- */
const YT_DEFAULT='rFZHOHl-L8A';
const MU=Object.assign({on:false,vol:40,id:YT_DEFAULT,ch:null},LS.get('wh.music'));
if(MU.id==='jfKfPfyJRdk'&&!MU.ch)MU.id=YT_DEFAULT; // earlier default
const saveMU=()=>LS.set('wh.music',MU);
let yt=null,ytReady=false,ytWant=null;
// Accepts watch?v=, youtu.be/, /live/, /embed/, /shorts/ links, a bare video id,
// or a channel link (youtube.com/channel/UC...) which always plays that channel's current live stream.
function parseYT(t){t=String(t||'').trim();
  const c=t.match(/youtube\.com\/channel\/(UC[\w-]{22})/);if(c)return {ch:c[1]};
  const m=t.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([\w-]{11})(?![\w-])/);if(m)return {id:m[1]};
  return /^[\w-]{11}$/.test(t)?{id:t}:null}
const mMsg=t=>$('mMsg').textContent=t;
const srcLabel=()=>MU.ch?'Following the channel’s live stream.':MU.id===YT_DEFAULT?'Your default stream.':'Your pasted video.';
function loadYT(){
  if(yt)return;
  const events={onReady:()=>{ytReady=true;yt.setVolume(MU.vol);ytWant=null;syncMusic()},
    onStateChange:e=>{if(e.data===0)mMsg('This stream has ended. Paste today’s link above to keep listening.')},
    onError:()=>mMsg(MU.ch?'That channel isn’t live right now. Paste a video link instead.':'This stream has ended or can’t play here. Paste today’s link above.')};
  const mk=()=>{
    if(MU.ch){$('ybox').innerHTML=`<iframe id="ytFrame" title="Music" allow="autoplay; encrypted-media" src="https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(MU.ch)}&enablejsapi=1&playsinline=1&origin=${encodeURIComponent(location.origin)}"></iframe>`;yt=new YT.Player('ytFrame',{events})}
    else yt=new YT.Player('ytBox',{videoId:MU.id,width:'100%',height:'100%',playerVars:{playsinline:1,rel:0},events});
    mMsg(srcLabel())};
  if(window.YT&&YT.Player)return mk();
  window.onYouTubeIframeAPIReady=mk;if(!document.getElementById('ytApi')){const sc=document.createElement('script');sc.id='ytApi';sc.src='https://www.youtube.com/iframe_api';document.head.appendChild(sc)}
}
function rebuildYT(){if(yt){try{yt.destroy()}catch(e){}}yt=null;ytReady=false;ytWant=null;$('ybox').innerHTML='<div id="ytBox"></div>';if(MU.on)loadYT()}
function syncMusic(){
  const want=!!(MU.on&&S.run&&!S.run.paused&&mine());
  $('mState').textContent=!MU.on?'':want?' · playing':' · plays with timer';
  if(!ytReady||want===ytWant)return;ytWant=want;
  try{want?yt.playVideo():yt.pauseVideo()}catch(e){}
}
function drawMusic(){$('setLinkNow').textContent='Now: '+(MU.ch?'the channel’s live stream':MU.id===YT_DEFAULT?'your default stream':'youtu.be/'+MU.id)+'.';$('setLinkReset').hidden=MU.id===YT_DEFAULT&&!MU.ch;$('music').classList.toggle('on',MU.on);$('mBody').hidden=!MU.on;$('mToggle').setAttribute('aria-pressed',String(MU.on));$('mVol').value=MU.vol;$('mReset').hidden=MU.id===YT_DEFAULT&&!MU.ch}
$('mToggle').onclick=()=>{MU.on=!MU.on;saveMU();drawMusic();if(MU.on)loadYT();else ytWant=null;syncMusic()};
$('mVol').oninput=()=>{MU.vol=+$('mVol').value;saveMU();if(ytReady)yt.setVolume(MU.vol)};
function useLink(){const v=parseYT($('mLink').value);
  if(!v){mMsg('That doesn’t look like a YouTube link. Copy it from the address bar or Share > Copy link.');return false}
  if(v.ch){MU.ch=v.ch}else{MU.ch=null;MU.id=v.id}saveMU();$('mLink').value='';drawMusic();rebuildYT();return true}
$('mSet').onclick=()=>useLink();
$('setLinkBtn').onclick=()=>{$('mLink').value=$('setLink').value;if(useLink()){$('setLink').value=''}else $('setLinkNow').textContent='That doesn’t look like a YouTube link.'};
$('setLinkReset').onclick=()=>$('mReset').click();
$('mLink').addEventListener('keydown',e=>{if(e.key==='Enter')useLink()});
$('setLink').addEventListener('keydown',e=>{if(e.key==='Enter')$('setLinkBtn').click()});
$('mLink').addEventListener('paste',()=>setTimeout(()=>{if(parseYT($('mLink').value))useLink()},0));
$('mReset').onclick=()=>{MU.id=YT_DEFAULT;MU.ch=null;saveMU();drawMusic();rebuildYT()};
drawMusic();if(MU.on)loadYT();

const days=n=>n+(n===1?' day':' days');
const i18=(t,today)=>t===today?'Today':t===addDays(today,-1)?'Yesterday':dfmt(t,{weekday:'short',day:'numeric'});
function renderHist(){
  const fs=$('filter'),opts=[['all','All categories'],...liveCats().map(c=>[c.id,c.name+' only'])];
  if(fs.dataset.sig!==JSON.stringify(opts)){const v=fs.value;fs.innerHTML=opts.map(([k,l])=>`<option value="${esc(k)}">${esc(l)}</option>`).join('');fs.value=opts.some(o=>o[0]===v)?v:'all';fs.dataset.sig=JSON.stringify(opts)}
  const f=fs.value;const list=allSessions().filter(s=>f==='all'||act(s.a).cat===f).sort((a,b)=>b.s-a.s);
  const by=new Map();list.forEach(s=>{const k=dkey(s.s);if(!by.has(k))by.set(k,[]);by.get(k).push(s)});
  const keys=[...by.keys()];const today=sod(Date.now());
  if(!keys.length){$('hist').innerHTML=`<p class="empty">${S.loaded?`No sessions yet. Press an activity above to start timing, use <b>Add a session</b> for time you've already spent, or bring in your old history under <b>Your data</b> below.`:'Loading your history…'}</p>`;$('moreBtn').hidden=true;return}
  $('hist').innerHTML=keys.slice(0,histDays).map(k=>{const ss=by.get(k);const v={t:0};ss.forEach(s=>{const k=act(s.a).cat;v[k]=(v[k]||0)+s.e-s.s});const t=ss[0].s;const lab=i18(sod(t),today);
    return `<div class="day"><div class="dh"><span>${esc(lab==='Today'||lab==='Yesterday'?lab+', '+dfmt(t,{day:'numeric',month:'short'}):dfmt(t,{weekday:'long',day:'numeric',month:'long',year:new Date(t).getFullYear()!==new Date().getFullYear()?'numeric':undefined}))}</span><span class="tot">${catKeys(v).map(k=>`<span class="kc" style="${cvars(cat(k).color)}">${hm(v[k])} ${esc(cat(k).name.toLowerCase())}</span>`).join('&ensp;')}</span></div>`+
      ss.map(s=>{const a=act(s.a);return `<button class="ses" data-edit="${esc(s.id)}"><span class="tm">${tfmt(s.s)} to ${tfmt(s.e)}</span><span class="nm"><i class="sdot" style="background:${palOf(cat(a.cat).color).c}"></i>${esc(a.name)}${s.n?`<small>${esc(s.n)}</small>`:''}${s.auto?' <span class="flag">auto-stopped at sleep</span>':''}</span><span class="du">${hm(s.e-s.s)}</span></button>`}).join('')+'</div>'}).join('');
  $('moreBtn').hidden=keys.length<=histDays;
}
function setSync(kind,txt){const el=$('sync');el.className='sync'+(kind==='ok'?'':' '+kind);$('syncTxt').textContent=txt}

/* ---------- Settings: categories and their activities ---------- */
// Everything is edited in place: tap a name to rename it, the dot to recolour, ⋯ for the rest.
let editAt=null,popFn=null,popFor=null;
const DOTS='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="6" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18" cy="12" r="1.8" fill="currentColor"/></svg>';
function freeColor(){const used=new Set(liveCats().map(c=>String(c.color).toLowerCase()));return (PAL.find(p=>!used.has(p.c))||PAL[S.cats.length%PAL.length]).c}
const inl=(t,id,v,max,ph)=>`<input class="inl" data-inl="${t}" data-id="${esc(id)}" value="${esc(v)}" maxlength="${max}" placeholder="${esc(ph||'')}" aria-label="${esc(ph||'Name')}" enterkeyhint="done" autocomplete="off">`;
const legacyMsg=()=>toast('To add, rename or recolour categories, run upgrade-categories.sql in Supabase once, then reload.','OK',()=>{});
function renderActs(force){
  const box=$('acts');if(!force&&box.contains(document.activeElement)&&document.activeElement.matches('input'))return;
  $('catWarn').hidden=!S.legacy;
  const E=(t,id)=>editAt&&editAt.t===t&&editAt.id===id;
  box.innerHTML=liveCats().map(c=>{const list=S.acts.filter(a=>!a.gone&&a.cat===c.id).sort(bySort);
    return `<section class="cgrp" style="${cvars(c.color)}">
      <div class="chead"><button class="swatch" data-pal="${esc(c.id)}" aria-label="Colour of ${esc(c.name)}" title="Change colour"></button>${E('cat',c.id)?inl('cat',c.id,c.name,30,'Category name'):`<button class="cname" data-cren="${esc(c.id)}" title="Tap to rename">${esc(c.name)}</button>`}<span class="ccount">${list.length?list.length+(list.length===1?' activity':' activities'):'no activities yet'}</span><button class="more" data-cmenu="${esc(c.id)}" aria-label="More for ${esc(c.name)}" title="More">${DOTS}</button></div>
      <div class="apills">${list.map(a=>E('act',a.id)?inl('act',a.id,a.name,40,'Activity name'):`<span class="apill"><button class="aname" data-aren="${esc(a.id)}" title="Tap to rename">${esc(a.name)}</button><button class="ax" data-amenu="${esc(a.id)}" aria-label="More for ${esc(a.name)}" title="More">${DOTS}</button></span>`).join('')}${E('new',c.id)?inl('new',c.id,'',40,'New activity'):`<button class="addp" data-addact="${esc(c.id)}">+ Add activity</button>`}</div></section>`}).join('')
   +(editAt&&editAt.t==='newcat'?`<section class="cgrp" style="${cvars(editAt.color)}"><div class="chead"><span class="swatch"></span>${inl('newcat','','',30,'Category name, e.g. Health')}</div><p class="small" style="margin:8px 4px 0">Press Enter, then add its activities.</p></section>`:'')
   ;
  box.closest('.set').querySelector('.addcat.top').hidden=!!(editAt&&editAt.t==='newcat');
  const f=box.querySelector('input.inl');if(f){f.focus();if(f.value)f.select()}
}
function closeEdit(){editAt=null;renderActs(true)}
function commitInl(el,enter){
  if(el.dataset.done)return;el.dataset.done='1';
  const t=el.dataset.inl,id=el.dataset.id,v=el.value.trim();
  if(t==='cat'){const c=S.cats.find(x=>x.id===id);if(c&&v&&v!==c.name){c.name=v.slice(0,30);saveCat(c)}}
  else if(t==='act'){const a=S.acts.find(x=>x.id===id);if(a&&v&&v!==a.name){a.name=v.slice(0,40);saveAct(a)}}
  else if(t==='new'&&v){const a={id:uuid(),name:v.slice(0,40),cat:id,sort:S.acts.length?Math.max(...S.acts.map(x=>x.sort||0))+1:0,gone:0};S.acts.push(a);saveAct(a);
    if(enter){editAt={t:'new',id};render();renderActs(true);return}}
  else if(t==='newcat'&&v){const c={id:uuid(),name:v.slice(0,30),color:editAt.color,sort:S.cats.length?Math.max(...S.cats.map(x=>x.sort||0))+1:0,gone:0,lk:null};S.cats.push(c);saveCat(c);
    if(enter){editAt={t:'new',id:c.id};render();renderActs(true);return}}
  editAt=null;render();renderActs(true)}
$('acts').addEventListener('keydown',e=>{const el=e.target.closest('input.inl');if(!el)return;
  if(e.key==='Enter'){e.preventDefault();commitInl(el,true)}else if(e.key==='Escape'){el.dataset.done='1';closeEdit()}});
$('acts').addEventListener('focusout',e=>{const el=e.target.closest('input.inl');if(el)setTimeout(()=>{if(el.isConnected)commitInl(el,false)},0)});
document.querySelector('.addcat.top').addEventListener('click',()=>{if(S.legacy)return legacyMsg();editAt={t:'newcat',color:freeColor()};renderActs(true)});
$('acts').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.cren){if(S.legacy)return legacyMsg();editAt={t:'cat',id:d.cren};renderActs(true)}
  else if(d.aren){editAt={t:'act',id:d.aren};renderActs(true)}
  else if(d.addact){editAt={t:'new',id:d.addact};renderActs(true)}
  else if(d.addcat){if(S.legacy)return legacyMsg();editAt={t:'newcat',color:freeColor()};renderActs(true)}
  else if(d.pal){if(S.legacy)return legacyMsg();catMenu(b,d.pal,true)}
  else if(d.cmenu){catMenu(b,d.cmenu,false)}
  else if(d.amenu){actMenu(b,d.amenu)}});

/* small floating menu */
function openPop(anchor,html,fn){
  const p=$('pop');if(popFor===anchor&&!p.hidden){closePop();return}
  p.innerHTML=html;p.hidden=false;popFn=fn;popFor=anchor;anchor.setAttribute('aria-expanded','true');
  const r=anchor.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;
  p.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
  p.style.top=(r.bottom+6+h>innerHeight-8?Math.max(8,r.top-6-h):r.bottom+6)+'px';
  const first=p.querySelector('button');if(first)first.focus({preventScroll:true})}
function closePop(){const p=$('pop');if(p.hidden)return;p.hidden=true;if(popFor){popFor.setAttribute('aria-expanded','false');if(popFor.isConnected)popFor.focus({preventScroll:true})}popFn=null;popFor=null}
$('pop').addEventListener('click',e=>{const b=e.target.closest('button[data-p]');if(!b||!popFn)return;const fn=popFn;closePop();fn(b.dataset.p,b.dataset.v)});
document.addEventListener('click',e=>{if(!$('pop').hidden&&!e.target.closest('#pop')&&e.target.closest('button')!==popFor)closePop()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('pop').hidden)closePop()});
addEventListener('resize',closePop);addEventListener('hashchange',closePop);
const swatches=c=>`<div class="psw" role="group" aria-label="Colour">${PAL.map(p=>`<button class="sw${p.c===String(c.color).toLowerCase()?' on':''}" data-p="col" data-v="${p.c}" style="--c:${p.c}" aria-label="${p.n}" title="${p.n}"></button>`).join('')}</div>`;
function catMenu(anchor,id,colourOnly){
  const c=S.cats.find(x=>x.id===id);if(!c)return;
  const live=liveCats(),i=live.indexOf(c);
  const html=colourOnly?swatches(c):`<div class="pmenu">${S.legacy?'':`<button data-p="ren">Rename</button>${swatches(c)}`}<button data-p="up"${i<=0?' disabled':''}>Move up</button><button data-p="down"${i>=live.length-1?' disabled':''}>Move down</button><hr><button data-p="del" class="danger">Remove category</button></div>`;
  openPop(anchor,html,(k,v)=>{
    if(k==='col'){if(S.legacy)return legacyMsg();c.color=v;saveCat(c);render()}
    else if(k==='ren'){editAt={t:'cat',id};renderActs(true)}
    else if(k==='up'||k==='down'){const j=k==='up'?i-1:i+1;[live[i],live[j]]=[live[j],live[i]];live.forEach((x,n)=>{if(x.sort!==n){x.sort=n;if(!S.legacy)saveCat(x)}});render()}
    else if(k==='del')removeCat(c)})}
function removeCat(c){
  if(S.legacy)return legacyMsg();
  if(liveCats().length<=1){toast('Keep at least one category. Add another before removing this one.','OK',()=>{});return}
  const list=S.acts.filter(a=>!a.gone&&a.cat===c.id);
  if(S.run&&list.some(a=>a.id===S.run.a))stop(Date.now(),'manual');
  c.gone=1;saveCat(c);list.forEach(a=>{a.gone=1;saveAct(a)});render();
  toast(c.name+' removed'+(list.length?' with its '+list.length+' activit'+(list.length===1?'y':'ies'):'')+'. Past sessions stay in your history.','Undo',()=>{c.gone=0;saveCat(c);list.forEach(a=>{a.gone=0;saveAct(a)});render()})}
function actMenu(anchor,id){
  const a=S.acts.find(x=>x.id===id);if(!a)return;const others=liveCats().filter(c=>c.id!==a.cat);
  openPop(anchor,`<div class="pmenu"><button data-p="ren">Rename</button>${others.length?`<div class="plab">Move to</div>${others.map(c=>`<button data-p="mv" data-v="${esc(c.id)}"><i style="background:${palOf(c.color).c}"></i>${esc(c.name)}</button>`).join('')}`:''}<hr><button data-p="del" class="danger">Remove</button></div>`,(k,v)=>{
    if(k==='ren'){editAt={t:'act',id};renderActs(true)}
    else if(k==='mv'){const from=a.cat;a.cat=v;saveAct(a);render();toast(a.name+' moved to '+cat(v).name+'. Its past sessions move with it.','Undo',()=>{a.cat=from;saveAct(a);render()})}
    else if(k==='del'){if(S.run&&S.run.a===a.id)stop(Date.now(),'manual');a.gone=1;saveAct(a);render();toast(a.name+' removed. Its past sessions stay in your history.','Undo',()=>{a.gone=0;saveAct(a);render()})}})}

/* ---------- dialog ---------- */
let editing=null;
const toInputDate=t=>dkey(t),toInputTime=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
function openDlg(s){editing=s||null;$('dTitle').textContent=s?'Edit session':'Add a session';$('dDel').hidden=!s;$('dErr').textContent='';
  {const ok=a=>!a.gone||(s&&a.id===s.a),groups=[...liveCats(),...S.cats.filter(c=>c.gone)];const known=new Set(groups.map(c=>c.id));
   $('dAct').innerHTML=groups.map(c=>{const l=S.acts.filter(a=>a.cat===c.id&&ok(a)).sort(bySort);return l.length?`<optgroup label="${esc(c.name)}">${l.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</optgroup>`:''}).join('')
     +S.acts.filter(a=>ok(a)&&!known.has(a.cat)).map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}
  const now=Date.now(),st=s?s.s:now-3600000,en=s?s.e:now;
  $('dAct').value=s?s.a:(S.acts.find(a=>!a.gone)||{}).id||'';$('dDate').value=toInputDate(st);$('dStart').value=toInputTime(st);$('dEnd').value=toInputTime(en);$('dNote').value=s?s.n||'':'';
  $('dlg').showModal()}
$('dform').addEventListener('submit',e=>{e.preventDefault();
  const [y,mo,d]=$('dDate').value.split('-').map(Number),[h1,m1]=$('dStart').value.split(':').map(Number),[h2,m2]=$('dEnd').value.split(':').map(Number);
  if(!y||isNaN(h1)||isNaN(h2)){$('dErr').textContent='Fill in the date, start and end.';return}
  const s=new Date(y,mo-1,d,h1,m1).getTime();let en=new Date(y,mo-1,d,h2,m2).getTime();if(en<=s)en=addDays(en,1);
  if(en-s>20*3600000){$('dErr').textContent='That is over 20 hours. Check the times.';return}
  if(en>Date.now()+MIN){$('dErr').textContent='The session can’t end in the future.';return}
  if(!$('dAct').value){$('dErr').textContent='Add an activity first.';return}
  if(editing){const x=S.ss.find(q=>q.id===editing.id);if(x){Object.assign(x,{a:$('dAct').value,s,e:en,n:$('dNote').value.trim().slice(0,140)});saveSes(x)}}
  else addSession({id:uuid(),a:$('dAct').value,s,e:en,n:$('dNote').value.trim().slice(0,140)});
  $('dlg').close();render()});
$('dCancel').onclick=()=>$('dlg').close();
$('dDel').onclick=()=>{const s=removeSession(editing.id);$('dlg').close();render();toast('Session deleted.','Undo',()=>{if(s){addSession(s);render()}})};

/* ---------- toast ---------- */
function toast(msg,label,fn){$('tMsg').textContent=msg;$('tAct').textContent=label;$('tAct').onclick=()=>{fn();hideToast()};$('toast').classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,60000)}
function hideToast(){$('toast').classList.remove('on')}
$('tX').onclick=hideToast;

/* ---------- events ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!me)return;
  if(b.dataset.start){sel=b.dataset.start;LS.set('wh.sel',sel);render()}
  else if(b.dataset.edit){const s=allSessions().find(x=>x.id===b.dataset.edit);if(s)openDlg(s)}});
$('stopBtn').onclick=()=>{sfx('stop');stop(Date.now(),'manual')};
const ICON={play:'<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4a1 1 0 0 0 0-1.8l-10-6.4c-.7-.4-1.6.1-1.6.9z" fill="currentColor"/></svg>',
  pause:'<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.6" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.6" fill="currentColor"/></svg>'};
$('playBtn').onclick=()=>{unlockAudio();const r=S.run;if(r&&!r.paused&&(!sel||sel===r.a)){sfx('pause');pause()}else{sfx('play');play()}};
document.addEventListener('keydown',e=>{if(e.code!=='Space'||!me||e.target.closest('input,textarea,select,button,dialog'))return;e.preventDefault();$('playBtn').click()});
let noteT=0;$('note').addEventListener('input',()=>{if(!S.run)return;clearTimeout(noteT);noteT=setTimeout(()=>{if(!S.run)return;S.run.note=$('note').value.trim().slice(0,140);saveRun()},1200)});
$('autoOn').onchange=()=>{S.set.auto=$('autoOn').checked;if(S.set.auto)beat();saveSet();render()};
$('autoMin').onchange=()=>{S.set.min=Number($('autoMin').value);saveSet();render()};
$('addBtn').onclick=()=>openDlg(null);
$('filter').onchange=renderHist;
$('moreBtn').onclick=()=>{histDays+=14;renderHist()};
async function copy(txt,btn){const o=btn.textContent;try{await navigator.clipboard.writeText(txt);btn.textContent='Copied'}catch(e){$('imp').value=txt;btn.textContent='Copy blocked: text is in the box below'}setTimeout(()=>btn.textContent=o,2500)}
$('cpJson').onclick=e=>copy(JSON.stringify({app:'work-hobby-log',v:3,cats:S.cats.map(({lk,...c})=>({...c,legacy_kind:lk||null})),acts:S.acts.map(({lg,...a})=>a),sessions:S.ss.map(({lg,...s})=>s)}),e.currentTarget);
$('cpCsv').onclick=e=>copy('date,start,end,minutes,activity,category,note,auto_stopped\n'+allSessions().slice().sort((a,b)=>a.s-b.s).map(s=>{const a=act(s.a);return [dkey(s.s),toInputTime(s.s),toInputTime(s.e),Math.round((s.e-s.s)/MIN),a.name,cat(a.cat).name,s.n||'',s.auto?'yes':''].map(v=>/[",\n]/.test(v)?'"'+String(v).replace(/"/g,'""')+'"':v).join(',')}).join('\n'),e.currentTarget);

/* ---------- import from the old tracker ---------- */
// Accepts: the old page's "Copy backup (JSON)", the Mac server's /api/docs, or the old browser copy (wh.v1).
function readBackup(d){
  if(!d||typeof d!=='object')throw 0;
  if(Array.isArray(d.acts)&&Array.isArray(d.sessions))return {cats:Array.isArray(d.cats)?d.cats:[],acts:d.acts,sessions:d.sessions};
  if(Array.isArray(d.acts)&&d.months)return {acts:d.acts,sessions:Object.values(d.months).flat()};
  if(d.meta&&Array.isArray(d.meta.acts))return {acts:d.meta.acts,sessions:Object.entries(d).filter(([k])=>k.startsWith('m-')).flatMap(([,v])=>v.sessions||[])};
  throw 0;
}
$('impFile').onchange=async()=>{const f=$('impFile').files[0];if(f){$('imp').value=await f.text();$('impMsg').textContent='File loaded. Press Import.'}};
$('impBtn').onclick=async()=>{
  const msg=t=>$('impMsg').textContent=t;let b;
  try{b=readBackup(JSON.parse($('imp').value))}catch(e){msg('That doesn’t look like a backup from the tracker.');return}
  if(!me||!S.loaded){msg('Wait until your history has loaded, then try again.');return}
  $('impBtn').disabled=true;
  try{
    // 1. categories (backups from this version): match by id, Work/Hobby, or name; otherwise add it
    const cmap={};
    for(const c of b.cats||[]){if(!c||c.id==null)continue;const name=String(c.name||'Category').trim().slice(0,30)||'Category',lk=c.legacy_kind||c.lk||null;
      let x=S.cats.find(q=>q.id===c.id)||(lk&&S.cats.find(q=>q.lk===lk))||S.cats.find(q=>q.name.toLowerCase()===name.toLowerCase());
      if(!x&&!S.legacy){x={id:uuid(),name,color:/^#[0-9a-f]{6}$/i.test(c.color)?c.color:freeColor(),sort:S.cats.length,gone:c.gone?1:0,lk:null};S.cats.push(x);saveCat(x)}
      cmap[String(c.id)]=x?x.id:lkCat('work')}
    // 2. activities: reuse one with the same old id, or the same name and category; otherwise add it
    const map={},newActs=[];
    for(const a of b.acts){if(!a||a.id==null)continue;const lid=String(a.id),cid=cmap[String(a.cat)]||lkCat(a.kind),name=String(a.name||'Activity').trim().slice(0,40)||'Activity';
      let x=S.acts.find(q=>q.id===lid||q.lg===lid)||S.acts.find(q=>q.name.toLowerCase()===name.toLowerCase()&&q.cat===cid);
      if(!x){x={id:uuid(),name,cat:cid,gone:a.gone?1:0,sort:S.acts.length,lg:lid};S.acts.push(x);newActs.push(x)}
      map[lid]=x.id}
    if(outbox.length)await flush();
    if(newActs.length){const r=await sb.from('activities').upsert(newActs.map(a=>({...actRow(a),legacy_id:a.lg})),{onConflict:'id'});if(r.error)throw r.error}
    // 3. sessions: skip any already here
    const seen=new Set();S.ss.forEach(s=>{seen.add(s.id);if(s.lg)seen.add(s.lg)});
    const rows=[];let skipped=0;
    for(const s of b.sessions){const st=+s?.s,en=+s?.e;if(!s||s.id==null||!(en>st)||!map[String(s.a)]){skipped++;continue}const lid=String(s.id);if(seen.has(lid))continue;seen.add(lid);
      rows.push({...sesRow({id:uuid(),a:map[String(s.a)],s:st,e:en,n:String(s.n||''),auto:s.auto?1:0}),legacy_id:lid})}
    for(let i=0;i<rows.length;i+=500){msg('Importing… '+i+' of '+rows.length);
      const r=await sb.from('sessions').upsert(rows.slice(i,i+500),{onConflict:'user_id,legacy_id',ignoreDuplicates:true});if(r.error)throw r.error}
    $('imp').value='';$('impFile').value='';
    msg('Added '+rows.length+' session'+(rows.length===1?'':'s')+(newActs.length?' and '+newActs.length+' activit'+(newActs.length===1?'y':'ies'):'')+'.'+(skipped?' Skipped '+skipped+' that were incomplete.':''));
    await pull();
  }catch(e){console.error(e);msg('Import stopped: '+(e.message||'could not reach the database')+'. Nothing is lost; you can try again.');await pull()}
  finally{$('impBtn').disabled=false}
};

/* ---------- configuration and sign-in ---------- */
function show(view){for(const v of ['cfgView','authView','appView'])$(v).hidden=v!==view;$('who').hidden=view!=='appView';$('navLinks').hidden=view!=='appView'}
function route(){const pg=/^#\/settings/.test(location.hash)?'settings':'tracker';
  $('pageTracker').hidden=pg!=='tracker';$('pageSettings').hidden=pg!=='settings';
  document.querySelectorAll('[data-nav]').forEach(a=>{if(a.dataset.nav===pg)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  tipEl.hidden=true;scrollTo(0,0);if(me&&pg==='tracker')renderSlow()}
addEventListener('hashchange',route);
function config(){const c=window.TRACKER_CONFIG||{};if(c.supabaseUrl&&c.supabaseKey)return {url:c.supabaseUrl,key:c.supabaseKey,fixed:true};const l=LS.get('wh.sb.cfg');return l&&l.url&&l.key?l:null}
$('cfgSave').onclick=()=>{let url=$('cfgUrl').value.trim().replace(/\/+$/,''),key=$('cfgKey').value.trim();
  if(/^[a-z0-9]{20}$/.test(url))url='https://'+url+'.supabase.co';
  if(!/^https:\/\/[^/]+$/.test(url)){$('cfgMsg').textContent='The URL should look like https://abcdefghijklm.supabase.co';return}
  if(key.length<20){$('cfgMsg').textContent='Paste the whole key.';return}
  LS.set('wh.sb.cfg',{url,key});boot()};
$('cfgReset').onclick=()=>{if(config()?.fixed){$('authMsg').textContent='This site’s database is set in config.js.';return}LS.del('wh.sb.cfg');location.reload()};
const here=()=>location.origin+location.pathname;
const authMsg=(t,bad)=>{const m=$('authMsg');m.className='msg'+(bad?' bad':'');m.textContent=t};
$('authForm').addEventListener('submit',async e=>{e.preventDefault();const email=$('email').value.trim(),password=$('pw').value;
  if(!password){authMsg('Type your password, or use the email link instead.',true);$('pw').focus();return}
  authMsg('Signing in…');$('pwBtn').disabled=true;
  const {error}=await sb.auth.signInWithPassword({email,password});$('pwBtn').disabled=false;
  if(error){authMsg(/invalid login/i.test(error.message)?'That email and password don’t match. If you haven’t set a password yet, sign in with the email link and set one under Your data.':error.message,true);return}
  LS.set('wh.email',email);$('pw').value=''});
$('sendBtn').onclick=async()=>{const email=$('email').value.trim();if(!$('email').checkValidity()||!email){authMsg('Type your email first.',true);$('email').focus();return}
  authMsg('Sending…');$('sendBtn').disabled=true;
  const {error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:here()}});$('sendBtn').disabled=false;
  if(error){authMsg(/rate limit/i.test(error.message)?'Too many sign-in emails were sent in the last hour. Sign in with your password instead, or try again later.':error.message,true);return}
  LS.set('wh.email',email);authMsg('Check your email ('+email+') and open the link on this device. If the email shows a code, you can type it below instead.');$('codeForm').hidden=false};
$('newPwBtn').onclick=async()=>{const pw=$('newPw').value,m=$('newPwMsg');
  if(pw.length<8){m.textContent='Use at least 8 characters.';return}
  $('newPwBtn').disabled=true;m.textContent='Saving…';
  const {error}=await sb.auth.updateUser({password:pw});$('newPwBtn').disabled=false;
  m.textContent=error?'Couldn’t set it: '+error.message:'Password set. Use it to sign in on your other devices.';if(!error)$('newPw').value=''};
$('codeForm').addEventListener('submit',async e=>{e.preventDefault();const m=$('authMsg');
  const {error}=await sb.auth.verifyOtp({email:$('email').value.trim()||LS.get('wh.email'),token:$('code').value.trim(),type:'email'});
  if(error){m.className='msg bad';m.textContent=error.message}});
$('outBtn2').onclick=()=>$('outBtn').click();
$('outBtn').onclick=async()=>{
  if(outbox.length&&!confirmOut){confirmOut=true;toast(outbox.length+' change'+(outbox.length===1?' hasn’t':'s haven’t')+' reached the database yet. They’ll sync next time you sign in on this browser.','Sign out anyway',()=>$('outBtn').click());return}
  confirmOut=false;if(!outbox.length)LS.del(ck());LS.del('wh.beat');await sb.auth.signOut();};
let confirmOut=false;

function signedIn(user){
  if(me&&me.id===user.id)return;
  me=user;$('whoEmail').textContent=user.email||'';$('accEmail').textContent=user.email||'';
  const c=LS.get(ck());S=blank();if(c){Object.assign(S,c);S.loaded=true}
  if(!S.cats||!S.cats.length){S.legacy=true;S.cats=legacyCats();S.acts.forEach(a=>{if(!a.cat)a.cat=a.kind==='h'?'h':'w'})} // cache from before categories; the first pull replaces it
  outbox=LS.get(ok())||[];
  show('appView');render();check();pull();subscribe();flush();
  if(location.hash.includes('access_token'))history.replaceState(null,'',here());
  route();
}
function signedOut(){
  me=null;S=blank();outbox=[];if(channel){sb.removeChannel(channel);channel=null}
  show('authView');$('codeForm').hidden=true;$('email').value=LS.get('wh.email')||'';
  const h=new URLSearchParams(location.hash.slice(1));
  if(h.get('error_description')){$('authMsg').className='msg bad';$('authMsg').textContent=h.get('error_description')+'. Send yourself a new link.';history.replaceState(null,'',here())}
}
function boot(){
  const c=config();
  if(!c){show('cfgView');return}
  if(!window.supabase){show('authView');$('authMsg').className='msg bad';$('authMsg').textContent='Couldn’t load the Supabase library. Check your connection and reload.';return}
  sb=window.supabase.createClient(c.url,c.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  sb.auth.onAuthStateChange((ev,session)=>{setTimeout(()=>{session?.user?signedIn(session.user):signedOut()},0)});
}
boot();
}
