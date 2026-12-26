// Restrict the cache to this Pages project, even on a shared github.io origin.
const prefix='runa:'+self.registration.scope+':'
const version=prefix+'common-rose-1'
const files=['favicon.ico','assets/butterfly.png','archive.css','assets/fonts/manrope-latin-500-normal.woff2','assets/fonts/parisienne-latin-400-normal.woff2','assets/fonts/cormorant-garamond-latin-500-normal.woff2','assets/fonts/cormorant-garamond-latin-500-italic.woff2','./','index.html','app.js','style.css','cloud-sync.js','parsers.js','firebase-config.js','sunlight.js','assets/firebase.js']
const urls=files.map(path=>new URL(path,self.registration.scope).href)
self.addEventListener('install',event=>event.waitUntil(
  caches.open(version).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  url.search=''
  url.hash=''
  if(!urls.includes(url.href))return
  event.respondWith(caches.open(version).then(async cache=>(await cache.match(url.href))||fetch(event.request)))
})
