// Retire old cache-first client builds. Never mix modules across releases.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',ev=>ev.waitUntil((async()=>{
 await caches.delete("rpg-ota-assets-v2");await self.clients.claim();
})()));
