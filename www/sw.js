self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (url.origin === location.origin && /\.(js|jpg|jpeg|png|css)$/i.test(url.pathname)) {
    const rel = url.pathname.replace(/^\//, "");
    event.respondWith(
      caches.open("rpg-ota-assets-v1").then(cache =>
        cache.match(rel).then(cached => cached || fetch(event.request))
      )
    );
  }
});
