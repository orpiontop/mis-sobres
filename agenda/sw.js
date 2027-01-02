/* Mi agenda: guarda la app para que abra sin conexión. Solo toca sus propias cachés. */
const C='mi-agenda-v1',L='mi-agenda-libs';
const F=['./','index.html','puente.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','google/Calendario.gs','../firebase-config.js','fonts/figtree.woff2','fonts/young-serif.woff2'];
const V='https://www.gstatic.com/firebasejs/10.12.2/firebase-',LIB=['app','auth','firestore'].map(x=>V+x+'.js');
const llena=async()=>{const c=await caches.open(C);for(const u of F)if(!await c.match(u))await c.add(new Request(u,{cache:'reload'}));const l=await caches.open(L);for(const u of LIB)if(!await l.match(u))await l.add(u).catch(()=>{})};
self.addEventListener('install',e=>e.waitUntil(llena().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('mi-agenda-')&&x!==C&&x!==L).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='llena')e.waitUntil(llena())});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(u.href.startsWith('https://www.gstatic.com/firebasejs/')){e.respondWith(caches.open(L).then(async c=>await c.match(r.url)||fetch(r).then(x=>{if(x.ok)c.put(r.url,x.clone());return x})));return}
  if(u.origin!==location.origin)return;
  e.respondWith(caches.open(C).then(async c=>{const h=await c.match(r,{ignoreSearch:true}),n=fetch(r,{cache:'no-cache'}).then(x=>{if(x.ok)c.put(r.url.split('?')[0].split('#')[0],x.clone());return x});if(h){e.waitUntil(n.catch(()=>{}));return h}return n}));
});
