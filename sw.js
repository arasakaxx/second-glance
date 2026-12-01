const root=self.registration.scope;
const prefix='second-glance:'+root+':';
const version=prefix+'0527ec2353ddd599';
const assets=["index.html","bundle.js","style.css","manifest.webmanifest","icon.png","icon-512.png","fonts/body.woff2","fonts/bold.woff2","fonts/display.woff2","NOTICES.txt"].map(name=>new URL(name,root).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  let key=url.href;
  if(event.request.mode==='navigate' && url.origin+url.pathname===root)key=new URL('index.html',root).href;
  if(!assets.includes(key))return;
  event.respondWith(caches.open(version).then(cache=>cache.match(key)).then(hit=>hit||fetch(event.request)));
});
