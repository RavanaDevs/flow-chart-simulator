/*
 * Offline support for the Flowchart Simulator.
 *
 * Strategy:
 *   - Pages (navigations): network first, so a deploy is picked up as soon as
 *     the device is online; the cached copy is the fallback when it is not.
 *   - /_next/static/*: cache first. These files are content-hashed and never
 *     change under the same URL.
 *   - Other same-origin GETs (icons, manifest): stale-while-revalidate.
 *
 * On install the two pages are fetched and every static asset their HTML
 * references is precached. Chunks the page loads lazily after that (the
 * canvas is mounted with next/dynamic) are sent over by the page itself in a
 * CACHE_URLS message once the worker is ready — see pwa-provider.tsx.
 *
 * Bump VERSION only when this file's caching logic changes. Hashed assets do
 * not need it: the asset cache is trimmed by size instead.
 */

const VERSION = "v1";
const PAGE_CACHE = `flowchart-pages-${VERSION}`;
const ASSET_CACHE = `flowchart-assets-${VERSION}`;
const KNOWN_CACHES = [PAGE_CACHE, ASSET_CACHE];

// "/sql" is left out while FEATURES.SQL_SIMULATOR is off (lib/features.ts):
// it 404s in production, and a failed precache would abort the install.
const PAGES = ["/"];
const FILES = [
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png",
  "/icons/icon.svg",
];

const MAX_ASSETS = 300;
const NAVIGATION_TIMEOUT_MS = 4000;

const STATIC_ASSET_RE = /\/_next\/static\/[^"'\s)\\]+/g;

function isCacheableResponse(response) {
  return response && response.ok && response.type === "basic";
}

async function cacheAssets(urls) {
  const cache = await caches.open(ASSET_CACHE);
  await Promise.all(
    urls.map(async (url) => {
      try {
        if (await cache.match(url)) return;
        const response = await fetch(url, { cache: "no-cache" });
        if (isCacheableResponse(response)) await cache.put(url, response);
      } catch {
        // One missing asset should not fail the whole install.
      }
    })
  );
}

async function precachePage(path) {
  const response = await fetch(path, { cache: "reload" });
  if (!isCacheableResponse(response)) return [];
  const pages = await caches.open(PAGE_CACHE);
  await pages.put(path, response.clone());
  const html = await response.text();
  return Array.from(new Set(html.match(STATIC_ASSET_RE) || []));
}

async function trimAssets() {
  const cache = await caches.open(ASSET_CACHE);
  const keys = await cache.keys();
  const excess = keys.length - MAX_ASSETS;
  for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const assetLists = await Promise.all(
        PAGES.map((p) => precachePage(p).catch(() => []))
      );
      await cacheAssets([...FILES, ...assetLists.flat()]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith("flowchart-") && !KNOWN_CACHES.includes(n))
          .map((n) => caches.delete(n))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "CACHE_URLS" || !Array.isArray(data.urls)) return;

  const sameOrigin = data.urls
    .map((u) => {
      try {
        return new URL(u, self.location.origin);
      } catch {
        return null;
      }
    })
    .filter((u) => u && u.origin === self.location.origin && u.pathname.startsWith("/_next/static/"))
    .map((u) => u.pathname + u.search);

  event.waitUntil(cacheAssets(sameOrigin).then(trimAssets));
});

function pageKey(url) {
  return PAGES.includes(url.pathname) ? url.pathname : "/";
}

async function handleNavigation(request, url) {
  const pages = await caches.open(PAGE_CACHE);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), NAVIGATION_TIMEOUT_MS)
      ),
    ]);
    if (isCacheableResponse(response) && PAGES.includes(url.pathname)) {
      await pages.put(url.pathname, response.clone());
    }
    return response;
  } catch {
    const cached = (await pages.match(pageKey(url))) || (await pages.match("/"));
    if (cached) return cached;
    return new Response("You are offline and this page has not been saved yet.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function handleStatic(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (isCacheableResponse(response)) await cache.put(request, response.clone());
  return response;
}

async function handleOther(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (isCacheableResponse(response)) await cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Analytics beacons and Next's React Server Component payloads go straight
  // to the network. A failed RSC fetch makes Next fall back to a full page
  // load, which the navigation handler below can answer from the cache.
  if (url.pathname.startsWith("/_vercel/")) return;
  if (url.searchParams.has("_rsc") || request.headers.get("RSC") === "1") return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, url));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleStatic(request));
    return;
  }

  if (url.pathname.startsWith("/_next/")) return;

  event.respondWith(handleOther(request));
});
