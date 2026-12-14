'use strict';
/* Hält App und letzte Daten auf dem Handy bereit, damit beides auch ohne Internet geht. Die Daten bleiben dabei verschlüsselt. */
const APP='jobradar-app-910668520ad3',DATEN='jobradar-daten';
const TEILE=['./','app.css','app.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(TEILE.map(t=>new Request(t,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('jobradar-app-')&&k!==APP).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const daten=async req=>{
 const c=await caches.open(DATEN);
 try{
  const r=await fetch(req,{cache:'no-cache',signal:AbortSignal.timeout(15000)});
  if(r.ok){await c.put('daten.bin',r.clone());return r;}
 }catch(e){}
 const alt=await c.match('daten.bin');
 return alt?new Response(alt.body,{headers:{'X-Speicher':'1'}}):Response.error();
};
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(u.pathname.endsWith('/daten.bin')){e.respondWith(daten(e.request));return;}
 e.respondWith(caches.open(APP).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
