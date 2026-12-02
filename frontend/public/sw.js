const CACHE='cqc-pwa-v8';
const BOOT=['/','/sos','/icon.svg','/manifest.webmanifest'];
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(BOOT);
    // Discover Vite's hashed script/CSS from the generated HTML and precache them.
    // This keeps SOS reachable offline immediately after the initial installation.
    const html=await (await fetch('/')).text();
    const assets=[...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g)]
      .map(m=>new URL(m[1],self.location.origin))
      .filter(u=>u.origin===self.location.origin).map(u=>u.pathname+u.search);
    await cache.addAll([...new Set(assets)]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).then(response=>{
      const clone=response.clone();caches.open(CACHE).then(c=>c.put('/',clone));return response;
    }).catch(async()=>await caches.match('/')||new Response('Aplicação indisponível offline',{status:503})));
  }else{
    event.respondWith(caches.match(request).then(saved=>saved||fetch(request).then(response=>{
      if(response.ok){const clone=response.clone();caches.open(CACHE).then(c=>c.put(request,clone));}
      return response;
    })));
  }
});
