/* Mi agenda: cuenta, cifrado, sincronización y Google Calendar para la versión instalable.
   La página pide sus datos a window.claude.use(...); aquí se responden con Firebase y con tu script de Google. */
(() => {
const FBV='10.12.2',K='mi-agenda-',SAL='mis-sobres:';
window.AGENDA_APP=true;
window.AGENDA_MSG={server_not_connected:'Falta conectar Google Calendar. Hazlo en Ajustes, en la portada.',needs_reauth:'Google no acepta la conexión. Vuelve a conectarlo en Ajustes, en la portada.'};
const lee=(k,d)=>{try{return JSON.parse(localStorage.getItem(K+k))??d}catch{return d}},pon=(k,v)=>{try{v==null?localStorage.removeItem(K+k):localStorage.setItem(K+k,JSON.stringify(v))}catch{}};
const $=i=>document.getElementById(i),err=(code,message='')=>Object.assign(new Error(message||code),{code});
const aviso=t=>{const e=$('toast');if(!e)return;e.replaceChildren(Object.assign(document.createElement('span'),{textContent:t}),Object.assign(document.createElement('button'),{textContent:'Vale',onclick(){e.hidden=true}}));e.hidden=false};

// ---------- cifrado (igual que Mis sobres)
const b64=b=>{let s='';for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s)},de64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function derivar(clave,uid){const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(clave),'PBKDF2',false,['deriveBits']);return b64(await crypto.subtle.deriveBits({name:'PBKDF2',salt:e.encode(SAL+uid),iterations:210000,hash:'SHA-256'},k,256))}
const llave=raw=>crypto.subtle.importKey('raw',de64(raw),'AES-GCM',false,['encrypt','decrypt']);
async function cifra(k,o){const iv=crypto.getRandomValues(new Uint8Array(12));return{iv:b64(iv),c:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(o))))}}
const abre=async(k,d)=>JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:de64(d.iv)},k,de64(d.c))));

// ---------- Firebase
let fb=null;
const firebase=()=>fb||=(async()=>{
  const u='https://www.gstatic.com/firebasejs/'+FBV+'/',[A,U,F]=await Promise.all(['app','auth','firestore'].map(m=>import(u+'firebase-'+m+'.js')));
  const app=A.initializeApp(window.MS_FIREBASE,'agenda'),auth=U.getAuth(app);let db;
  try{db=F.initializeFirestore(app,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})})}catch{db=F.getFirestore(app)}
  return{U,F,auth,db};
})().catch(e=>{fb=null;throw e});

let sesion=null,entra;const dentro=new Promise(r=>entra=r);
const mem={T:new Map(),N:new Map(),P:new Map(),G:new Map(),I:new Map()},subs=[],viaje=new Map();
const foto=(m,f=()=>true)=>({docs:[...m].filter(([,v])=>f(v)).map(([id,v])=>({id,exists:true,data:()=>v})),metadata:{fromCache:false}});
let leido=false;
function reparte(){leido=true;for(const s of subs)s()}
// Lee una colección cifrada y mantiene al día la copia en memoria
function oye(q,parte,fin,mal){
  const{F}=sesion;let fila=Promise.resolve();
  return F.onSnapshot(q,s=>{const ch=s.docChanges();fila=fila.then(async()=>{
    for(const c of ch){const[t,id]=parte(c.doc.id);if(!mem[t]||viaje.get(t+id))continue;
      if(c.type==='removed'){mem[t].delete(id);continue}
      try{const v=await abre(sesion.k,c.doc.data());if(!viaje.get(t+id))mem[t].set(id,v)}catch{}}
    fin();
  })},mal);
}
function falloRed(e){
  const c=e?.code||'';
  if(c==='permission-denied'){aviso('Firebase no deja guardar la agenda. Mira «Permiso de Firebase» en Ajustes.');$('agPerm')&&($('agPerm').hidden=false)}
  else if(c==='resource-exhausted')aviso('Se ha llegado al límite gratis de hoy. Lo que apuntes se subirá mañana.');
  else aviso('No se ha podido guardar un cambio.');
}
function ref(t,id){
  const d=()=>{const{F,db,uid}=sesion;return t==='I'?F.doc(db,'users',uid,'agendaTinta',id):F.doc(db,'users',uid,'agenda',t+'_'+id)};
  const sube=async v=>{const c=t+id;viaje.set(c,(viaje.get(c)||0)+1);try{const x=await cifra(sesion.k,v);if(t==='I')x.d=id.slice(0,10);
      // sin señal, Firebase guarda el cambio en el dispositivo y lo sube al volver: no hay que esperar
      sesion.F.setDoc(d(),x).catch(falloRed)}finally{viaje.set(c,viaje.get(c)-1)}};
  return{
    get:async()=>({exists:mem[t].has(id),data:()=>mem[t].get(id)}),
    set:async v=>{mem[t].set(id,v);await sube(v)},
    update:async v=>{const a=mem[t].get(id);if(!a)throw err('invalid_argument');const n={...a};for(const k in v)n[k]=v[k]&&typeof v[k]==='object'&&!Array.isArray(v[k])?{...a[k],...v[k]}:v[k];if(n.s)for(const k in n.s)if(n.s[k]===null)delete n.s[k];mem[t].set(id,n);await sube(n)},
    delete:async()=>{mem[t].delete(id);sesion.F.deleteDoc(d()).catch(falloRed)},
    onSnapshot:f=>{const g=()=>f({exists:mem[t].has(id),data:()=>mem[t].get(id),metadata:{fromCache:false}});subs.push(g);if(leido)g();return()=>subs.splice(subs.indexOf(g),1)}
  };
}
const tipo=p=>p.endsWith('/lists/notas')?'N':p.endsWith('/lists/tinta')?'I':p.endsWith('/lists/ajustes')?'P':'T';
const db={
  doc:p=>{const i=p.lastIndexOf('/');return ref(tipo(p.slice(0,i)),p.slice(i+1))},
  collection:p=>{const t=tipo(p),r=[];return{
    doc:id=>ref(t,id),where(_,o,v){r.push(v);return this},
    onSnapshot(f,mal){
      if(t!=='I'){const g=()=>f(foto(mem[t]));subs.push(g);if(leido)g();return()=>subs.splice(subs.indexOf(g),1)}
      const{F,db:D,uid}=sesion,[a,b]=r,q=F.query(F.collection(D,'users',uid,'agendaTinta'),F.where('d','>=',a),F.where('d','<=',b));
      return oye(q,i=>['I',i],()=>f(foto(mem.I,v=>v.d>=a&&v.d<=b)),e=>{falloRed(e);mal?.(e)});
    }}}
};

// ---------- Google Calendar, con tu propio script
const cfgG=()=>mem.G.get('cfg');
async function script(o,c=cfgG()){
  if(!c?.url)throw err('server_not_connected');
  let r;try{r=await(await fetch(c.url,{method:'POST',body:JSON.stringify({...o,clave:c.clave}),signal:AbortSignal.timeout?.(45000)})).json()}catch{throw err('server_unavailable')}
  if(r.error==='clave')throw err('needs_reauth');if(r.error)throw err('tool_error',r.error);return r;
}
const W=new Map();let tW=0,pidiendo=false,otra=false;
const medianoche=s=>{const[y,m,d]=s.slice(0,10).split('-').map(Number);return new Date(y,m-1,d)};
const inst=e=>[e.start.date?+medianoche(e.start.date):Date.parse(e.start.dateTime),e.end.date?+medianoche(e.end.date):Date.parse(e.end.dateTime)];
async function pide(){
  clearTimeout(tW);if(!W.size)return;if(pidiendo){otra=true;return}pidiendo=true;const w=[...W.values()];
  try{
    const r=await script({accion:'eventos',cals:[...new Set(w.map(x=>x.i.calendarId))],desde:new Date(Math.min(...w.map(x=>+medianoche(x.i.startTime)))).toISOString(),hasta:new Date(Math.max(...w.map(x=>+medianoche(x.i.endTime)))).toISOString()});
    const t=Date.now(),g={};
    for(const x of w){const a=+medianoche(x.i.startTime),b=+medianoche(x.i.endTime),l=(r.eventos[x.i.calendarId]||[]).filter(e=>{const[p,q]=inst(e);return p<b&&q>a||p===q&&p>=a&&p<b});g[x.k]={t,l};if(W.has(x.n))x.f({type:'data',result:{payload:{events:l},cache:{storedAt:t}}})}
    pon('eventos',g);
  }catch(e){for(const x of w)if(W.has(x.n))x.f({type:'error',error:{code:e.code||'server_unavailable'}})}
  pidiendo=false;if(otra){otra=false;pide()}
}
const pronto=()=>{clearTimeout(tW);tW=setTimeout(pide,120)};
let nW=0;
const mcp={
  async callTool(_,t,i={}){
    if(t==='list_calendars'){try{const r=await script({accion:'calendarios'});pon('cals',r.calendarios);return{payload:{calendars:r.calendarios}}}catch(e){const c=lee('cals');if(c&&e.code==='server_unavailable')return{payload:{calendars:c}};throw e}}
    if(t==='create_event')return{payload:await script({accion:'crear',titulo:i.summary,dia:i.startTime.slice(0,10),todo:!!i.allDay,ini:i.allDay?'':new Date(i.startTime).toISOString(),fin:i.allDay?'':new Date(i.endTime).toISOString(),color:i.colorId||''})};
    throw err('tool_error');
  },
  watchTool(_,__,i,f){const n=++nW,k=i.calendarId+'|'+i.startTime.slice(0,7),g=lee('eventos',{})[k];W.set(n,{n,k,i,f});if(g)setTimeout(()=>W.has(n)&&f({type:'data',result:{payload:{events:g.l},cache:{storedAt:g.t}}}));pronto();return()=>W.delete(n)},
  invalidate:async()=>{await pide()}
};
setInterval(()=>{if(!document.hidden)pide()},90000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pronto()});addEventListener('online',pronto);

window.claude={use:async n=>{await dentro;return{db,mcp,user:{id:async()=>'yo'}}[n]||null}};

// ---------- entrar
async function arranca(uid,raw){
  const{F,db:D}=await firebase();sesion={F,db:D,uid,k:await llave(raw)};let gAntes='';
  oye(F.collection(D,'users',uid,'agenda'),i=>[i[0],i.slice(2)],()=>{reparte();const g=JSON.stringify(cfgG()||'');if(g!==gAntes){gAntes=g;pintaAj();if(g!=='""')$('act').click()}},falloRed);
  $('agLogin').hidden=true;entra();navigator.storage?.persist?.().catch(()=>{});
}
async function entrar(crear){
  const c=$('agMail').value.trim(),p=$('agPw').value,s=$('agKey').value,m=t=>$('agMsg').textContent=t;
  if(!c||!p)return m('Pon tu correo y tu contraseña.');if(s.length<6)return m('La clave secreta tiene al menos 6 caracteres.');
  m('Entrando…');document.querySelectorAll('#agLogin button').forEach(b=>b.disabled=true);
  try{
    const{U,F,auth,db:D}=await firebase(),uid=(await(crear?U.createUserWithEmailAndPassword:U.signInWithEmailAndPassword)(auth,c,p)).user.uid;
    const raw=await derivar(s,uid),k=await llave(raw),propio=F.doc(D,'users',uid,'agenda','C_check');
    let q=await F.getDoc(F.doc(D,'users',uid,'meta','check'));if(!q.exists())q=await F.getDoc(propio);
    if(q.exists()){try{await abre(k,q.data())}catch{throw err('clave')}}else await F.setDoc(propio,await cifra(k,{ok:'mi-agenda'}));
    pon('sesion',{uid,raw,correo:c});$('agPw').value=$('agKey').value='';pintaAj();await arranca(uid,raw);
  }catch(e){const x=e.code||'';m(x==='clave'?'La clave secreta no es correcta. Es la misma que pusiste en Mis sobres.':/invalid-credential|wrong-password|user-not-found/.test(x)?'Correo o contraseña incorrectos.':x.includes('email-already')?'Ese correo ya tiene cuenta: pulsa Entrar.':x.includes('weak')?'La contraseña debe tener al menos 6 caracteres.':x.includes('invalid-email')?'El correo no es válido.':x==='permission-denied'?'Has entrado, pero Firebase no deja guardar la agenda. Falta un permiso: pídeme ayuda en el chat de Claude.':'No se ha podido conectar. Comprueba que tienes internet.')}
  document.querySelectorAll('#agLogin button').forEach(b=>b.disabled=false);
}
// ---------- ajustes
let claveN='';
function pintaAj(){const s=lee('sesion'),g=cfgG();$('agQuien').textContent=s?'Has entrado como '+s.correo+'.':'';$('agGest').textContent=g?.url?'Conectado. Vale para todos tus dispositivos.':'Sin conectar. Se hace una vez, mejor desde el ordenador.';$('agPasos').open=!g?.url}
window.AGENDA_INICIO=()=>{
  $('agF').onsubmit=e=>{e.preventDefault();entrar(false)};$('agCrea').onclick=()=>entrar(true);
  $('agAbre').onclick=()=>{pintaAj();$('agG').textContent='';$('agAj').showModal()};$('agCierra').onclick=()=>$('agAj').close();
  $('agCopia').onclick=async()=>{const m=t=>$('agG').textContent=t;try{claveN||=cfgG()?.clave||b64(crypto.getRandomValues(new Uint8Array(24))).replace(/\W/g,'x');const t=(await(await fetch('google/Calendario.gs')).text()).replace('PON_AQUI_TU_CLAVE',claveN);$('agCod').value=t;$('agCod').hidden=false;$('agCod').select();await navigator.clipboard.writeText(t);m('Código copiado. Pégalo en Google.')}catch{m('No se ha podido copiar solo. Cópialo del cuadro.')}};
  $('agGua').onclick=async()=>{const u=$('agUrl').value.trim(),m=t=>$('agG').textContent=t;
    if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u))return m('La dirección empieza por https://script.google.com/macros/s/ y acaba en /exec.');
    const clave=claveN||cfgG()?.clave;if(!clave)return m('Primero copia el código con el botón de arriba.');
    m('Probando…');try{const r=await script({accion:'calendarios'},{url:u,clave});await ref('G','cfg').set({url:u,clave});m('Conectado: '+r.calendarios.length+' calendarios.');reparte();pintaAj();$('act').click()}
    catch(e){m(e.code==='needs_reauth'?'Ese script tiene otra clave. Copia el código otra vez, pégalo y vuelve a implementarlo.':e.code==='tool_error'?'El script ha fallado. Revisa que aceptaste los permisos.':'No contesta. Revisa que en «Quién tiene acceso» pusiste «Cualquier usuario».')}};
  $('agRegla').onclick=async()=>{try{await navigator.clipboard.writeText($('agRC').textContent);$('agG').textContent='Regla copiada.'}catch{}};
  $('agSale').onclick=async()=>{if($('agSale').dataset.ok){try{const{U,auth}=await firebase();await U.signOut(auth)}catch{}for(const k of['sesion','cals','eventos'])pon(k,null);location.reload()}else{$('agSale').dataset.ok=1;$('agSale').textContent='Pulsa otra vez para salir'}};
  const s=lee('sesion');
  if(s)arranca(s.uid,s.raw).then(async()=>{const{U,auth}=await firebase();U.onAuthStateChanged(auth,u=>{if(!u||u.uid!==s.uid){pon('sesion',null);$('agLogin').hidden=false;$('agMsg').textContent='Tu sesión ha caducado. Vuelve a entrar.'}})}).catch(()=>aviso('Abre la agenda una vez con internet en este dispositivo.'));
  else $('agLogin').hidden=false;
  if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(r=>r.active?.postMessage('llena')).catch(()=>{});
};
})();
