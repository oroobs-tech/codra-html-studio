import {pending,acknowledge} from './storage.js';

const cacheName='codra-assets-v8';
const assets=['/','/index.html','/style.css','/app.js','/lessons.js','/storage.js','/xlsx.js','/pdf.js','/codra.jpg','/codra-logo.png','/example.mp4','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('codra-assets-')&&key!==cacheName).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin||!assets.includes(url.pathname))return;
  event.respondWith((async()=>{
    const entry=await caches.match(url.pathname,{cacheName});
    if(!entry)return fetch(event.request);
    const partial=event.request.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/);
    if(!partial||url.pathname!=='/example.mp4')return entry;
    const data=await entry.arrayBuffer(),start=Number(partial[1]),end=Math.min(partial[2]?Number(partial[2]):data.byteLength-1,data.byteLength-1);
    if(start>end)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${data.byteLength}`}});
    return new Response(data.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':`bytes ${start}-${end}/${data.byteLength}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
  })());
});

self.addEventListener('sync',event=>{
  if(event.tag!=='codra-results')return;
  event.waitUntil((async()=>{
    let items=await pending();
    while(items.length){
      const batch=items.slice(0,16);
      const response=await fetch('/api/sync',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:batch.map(row=>row.item)})});
      if(!response.ok||!(await response.json()).ok)throw new Error('Sync deferred');
      await acknowledge(batch);
      items=await pending();
    }
    for(const client of await self.clients.matchAll())client.postMessage({type:'codra-synced'});
  })());
});
