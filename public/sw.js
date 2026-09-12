/**
 * Bitoron.bd service worker (PWA Phase 3).
 *
 * SECURITY MODEL — DEFAULT DENY. Bitoron serves role-dependent,
 * personalized HTML (reseller pricing, admin pages, account pages), so this
 * worker deliberately caches almost NOTHING:
 *
 *   NEVER cached (falls through to plain network):
 *     - HTML documents / navigations (incl. personalized product pages)
 *     - /api/* responses (auth, session, orders, wallets, payments, admin)
 *     - Server Actions (non-GET requests are never touched at all)
 *     - RSC payload requests (?_rsc= / Next-Router-* headers)
 *     - cross-origin traffic (Cloudinary images, fonts CDNs, anything)
 *     - /_next/image optimizer output and every other same-origin path
 *
 *   CACHED (exhaustive allowlist, same-origin GET only):
 *     - /_next/static/*  — content-hashed immutable build assets
 *     - /icons/*         — the PWA icon set (refreshed each SW version)
 *     - /icon.svg, /apple-icon.png — hash-queried conventional icons
 *
 * OFFLINE: navigations that fail get a small SYNTHETIC HTML response built
 * inline below — never a cached server-rendered page, so no user's session
 * chrome, role data, or stale account content can ever leak cross-user or
 * survive logout.
 *
 * UPDATE LIFECYCLE: no skipWaiting(), no clients.claim(). A new worker
 * activates only after existing pages close, so an old tab can never mix
 * with new caches. Activation purges every cache except the current
 * version.
 *
 * KILL SWITCH (emergency rollback): set NEXT_PUBLIC_ENABLE_SW=false and
 * deploy — the registrar component unregisters this worker from every
 * visiting browser. Independently, deploying a sw.js whose RETIRED constant
 * is true also self-unregisters and purges caches (belt and braces for
 * browsers that cached the old file).
 */

const CACHE_VERSION = "bitoron-static-v1";
const RETIRED = false;

/** Same-origin path prefixes/files allowed into the cache. Nothing else. */
const CACHEABLE_PATH_PATTERNS = [
  /^\/_next\/static\//,
  /^\/icons\//,
  /^\/(icon\.svg|apple-icon\.png)$/,
];

const OFFLINE_HTML =
  "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">" +
  "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
  "<title>You're offline — Bitoron.bd</title>" +
  "<style>body{font-family:system-ui,sans-serif;background:#fff7ef;color:#1f2937;" +
  "display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}" +
  ".card{max-width:24rem;padding:2.5rem;text-align:center}" +
  "h1{font-size:1.25rem;font-weight:800;margin:0 0 .5rem}" +
  "p{font-size:.9rem;color:#6b7280;margin:0 0 1.5rem}" +
  "button{background:#e87916;color:#fff;border:0;border-radius:9999px;" +
  "padding:.75rem 1.75rem;font-weight:600;font-size:.9rem;cursor:pointer}" +
  "</style></head><body><div class=\"card\">" +
  "<h1>You're offline</h1>" +
  "<p>Bitoron.bd needs an internet connection. Browsing, orders, and payments " +
  "don't work offline — nothing has been charged and no order was placed.</p>" +
  "<button onclick=\"location.reload()\">Try again</button>" +
  "</div></body></html>";

self.addEventListener("install", () => {
  // Nothing is precached: the offline fallback is synthetic, so installation
  // is instant and cannot fail on a missing route. No skipWaiting() on
  // purpose — see the update lifecycle note above.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (RETIRED) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
        await self.registration.unregister();
        return;
      }
      // Purge every cache from previous versions.
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("bitoron-static-") && k !== CACHE_VERSION).map((k) => caches.delete(k)),
      );
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Server Actions, auth POSTs, everything mutating: never intercepted.
  if (request.method !== "GET") return;

  // HTML documents: network-only. On network failure return the synthetic
  // offline page — never a cached document (no cross-user or post-logout
  // leakage is possible because no document is ever cached).
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            statusText: "Offline",
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
          }),
      ),
    );
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Cross-origin (Cloudinary, any CDN): untouched.
  if (url.origin !== self.location.origin) return;
  // API surface: network-only, explicitly, forever.
  if (url.pathname.startsWith("/api/")) return;
  // RSC/prefetch payloads of document routes: network-only.
  if (url.searchParams.has("_rsc") || request.headers.has("RSC") || request.headers.has("Next-Router-Prefetch")) return;
  // Default deny: only the exhaustive allowlist below is cached.
  if (!CACHEABLE_PATH_PATTERNS.some((pattern) => pattern.test(url.pathname))) return;

  event.respondWith(cacheFirst(request));
});

/** Cache-first for immutable, content-hashed assets; network on miss. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    // Only store clean successes; never store opaque/CORS-filtered bodies.
    if (response.ok && response.type !== "opaque" && response.type !== "opaqueredirect") {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const fallback = await cache.match(request);
    if (fallback) return fallback;
    return Response.error();
  }
}
