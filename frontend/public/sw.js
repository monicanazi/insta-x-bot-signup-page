const CACHE_NAME = "instaxbot-cache-v3";

self.addEventListener("install", (event) => {
  self.skipWaiting(); // immediately replace old SW
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(["/", "/index.html"]);
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      clients.claim(), // take control of all tabs immediately
      caches.keys().then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name)) // delete v1, v2 automatically
        )
      ),
    ])
  );
});

self.addEventListener("fetch", (event) => {
  const url = event.request.url;

  // Never cache API calls
  if (url.includes("/api/")) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Never cache non-GET
  if (event.request.method !== "GET") {
    event.respondWith(fetch(event.request));
    return;
  }

  // Navigation — network first, fallback to index.html
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() => caches.match("/index.html"))
    );
    return;
  }

  // Static assets — cache first
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});