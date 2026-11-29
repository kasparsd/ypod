// ypod's service worker: it keeps the app shell (the page, its script and stylesheet, the manifest
// and icons) so the installed app opens with no connection. That is all it does. It never touches a
// request for audio, a request with a Range header, or anything on another origin (sources and
// relays), so playback and the sources behave exactly as without it.

const CACHE = "ypod-shell-1";
const base = new URL("./", self.location).href;
// A script loaded with `crossorigin` sends an Origin header that the stored copy was not fetched with, and
// a server may Vary on it: the stored copy is still the right file.
const same = { ignoreVary: true };

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch(base, { cache: "reload" });
      const html = await page.clone().text();
      await cache.put(base, page);
      const named = [...html.matchAll(/(?:href|src)="([^"#:]+)"/gu)].map(
        (m) => new URL(m[1], base).href,
      );
      const fixed = ["manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"].map(
        (n) => new URL(n, base).href,
      );
      await cache.addAll([...new Set([...named, ...fixed])]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  if (request.destination === "audio" || request.destination === "video") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(base)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Built files have a hash in their name: the stored copy is the right one. The page itself and
      // anything else is fetched first, so a new release is picked up, and the stored copy is the fallback.
      if (url.pathname.includes("/assets/")) {
        const stored = await cache.match(request, same);
        if (stored) return stored;
      }
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put(request.mode === "navigate" ? base : request, fresh.clone());
        return fresh;
      } catch (error) {
        const stored = await cache.match(request.mode === "navigate" ? base : request, same);
        if (stored) return stored;
        throw error;
      }
    })(),
  );
});
