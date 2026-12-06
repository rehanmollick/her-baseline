// Her Baseline service worker.
// - Push: shows notifications and opens the app when one is tapped.
// - Offline: her app still opens with her last data. Hashed static files are cache-first; her pages
//   and her own data are network-first and fall back to the last copy. Nothing else is cached, and
//   any sign-in, sign-out or account switch clears her data (and the app can ask with "hb-clear").
const STATIC = "hb-static-v1";
const PAGES = "hb-pages-v1";
const DATA = "hb-data-v2";
const DATA_PATHS = new Set(["/api/me", "/api/session", "/api/me/settings"]);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => ![STATIC, PAGES, DATA].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

async function networkFirst(req, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req)) || (fallbackUrl && (await cache.match(fallbackUrl))) || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // any sign-in, sign-out or account switch, from any page: the last account's data leaves the cache
  if (url.pathname === "/api/session" && req.method !== "GET") {
    event.waitUntil(caches.delete(DATA));
    return;
  }
  if (req.method !== "GET") return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(cacheFirst(req));
  } else if (req.mode === "navigate" && url.pathname.startsWith("/app")) {
    event.respondWith(networkFirst(req, PAGES, "/app"));
  } else if (DATA_PATHS.has(url.pathname)) {
    event.respondWith(networkFirst(req, DATA));
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "hb-clear") event.waitUntil(caches.delete(DATA));
});

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { title: "Her Baseline", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(d.title || "Her Baseline", {
      body: d.body || "",
      icon: "/icons/192",
      badge: "/icons/96",
      data: { url: d.url || "/app" },
      tag: d.tag || "her-baseline",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
