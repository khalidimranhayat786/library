/* Offline shell and local demo. Authentication and private library API data are never cached. */
const CACHE_PREFIX = "mcsb-library-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v6`;
const OFFLINE_PAGE = "/offline.html";
const SHELL_ASSETS = [
  "/", OFFLINE_PAGE, "/manifest.webmanifest",
  "/images/mcs-crest.png", "/images/library-hero.jpg", "/images/cadets-clubs.jpg",
  "/images/app-icon-192.png", "/images/app-icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache each file on its own. cache.addAll() rejects as a whole when a single
    // file is missing, which used to stop the service worker from installing at all.
    await Promise.all(SHELL_ASSETS.map((url) => cache.add(url).catch(() => undefined)));
    // The root HTML contains only a loading shell, never account or cadet data.
    // Cache its versioned Next.js chunks so the demo can start without a server.
    const root = await cache.match("/");
    if (root) {
      const html = await root.text();
      const assets = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^" ]+)"/g)].map((match) => match[1].replaceAll("&amp;", "&")))];
      await Promise.all(assets.map((url) => cache.add(url).catch(() => undefined)));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "WARM_PUBLIC_ASSETS" || !Array.isArray(event.data.urls)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(event.data.urls.slice(0, 100).map(async (path) => {
      if (typeof path !== "string" || !(path.startsWith("/_next/static/") || path.startsWith("/images/"))) return;
      const url = new URL(path, self.location.origin);
      if (url.origin !== self.location.origin || await cache.match(url.href)) return;
      try { const response = await fetch(url.href); if (response.ok) await cache.put(url.href, response); }
      catch { /* Resource is optional if this browser is already offline. */ }
    }));
  })());
});

const unavailable = () => new Response(JSON.stringify({
  offline: true,
  error: "The online database is unavailable. Open your saved complete offline library, the Windows edition, or the browser-only demo.",
}), { status: 503, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (url.pathname === "/" && !url.search && response.ok) {
          const shell = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put("/", shell)));
        }
        return response;
      } catch {
        if (url.searchParams.get("demo") === "1" || url.searchParams.get("offline") === "1") {
          const shell = await caches.match("/");
          if (shell) return shell;
        }
        return (await caches.match(OFFLINE_PAGE)) || new Response("Offline", { status: 503 });
      }
    })());
    return;
  }

  // Do not store or replay any real librarian session, cadet record, or API response.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(fetch(request).catch(unavailable));
    return;
  }

  if (request.method === "GET" && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/images/") || url.pathname === "/manifest.webmanifest" || url.pathname === OFFLINE_PAGE)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const saved = await cache.match(request);
      if (saved) return saved;
      try {
        const response = await fetch(request);
        if (response.ok) event.waitUntil(cache.put(request, response.clone()));
        return response;
      } catch { return Response.error(); }
    })());
  }
});
