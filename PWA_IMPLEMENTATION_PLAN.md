# PWA_IMPLEMENTATION_PLAN.md — Read-Only Discovery & Implementation Plan

**Date:** 2026-09-12 · **Mode:** READ-ONLY. No source file modified, no dependency installed,
no database touched, no commit/push/deploy. This document is the only artifact created.

**Baseline:** `eff312f` (`fix(admin): show product save feedback`), local `main` == `origin/main`,
working tree clean apart from three pre-existing untracked audit docs.

---

## 1. Current PWA state — nothing exists

A repository-wide sweep (excluding `node_modules`, `.next`, `.git`, `backups`) returned **zero
files** for every PWA marker:

| Marker | Files | Marker | Files |
|---|---:|---|---:|
| `serviceWorker` / `service-worker` | 0 | `manifest.json` / `manifest.webmanifest` | 0 |
| `navigator.serviceWorker` | 0 | `workbox` | 0 |
| `beforeinstallprompt` / `appinstalled` | 0 | `next-pwa` | 0 |
| `display-mode` | 0 | `CacheStorage` / `indexedDB` | 0 |
| `sw.js` / `worker.js` | 0 | PWA dependency in `package.json` | 0 |

Bitoron is currently a plain server-rendered Next.js app. It is **not installable**, has **no
offline behaviour**, and registers **no service worker**. Phase 1 is genuinely greenfield —
there is no legacy PWA code to migrate or conflict with.

*(`standalone` matched 21 files only via `output: "standalone"` in `next.config.ts` and unrelated
prose; `offline` matched 6 files as ordinary copy.)*

## 2. Existing relevant infrastructure

| Area | Finding |
|---|---|
| **Next.js / React** | **15.5.20**, App Router (`src/app`), React 19.1.0, builds with `--turbopack` |
| **Output mode** | `output: "standalone"` — Hostinger/Passenger |
| **Metadata** | `generateMetadata()` → `rootMetadata(config)` in `src/lib/seo.ts`. Has `metadataBase`, `openGraph`. **No `icons`, no `themeColor`, no `manifest`, no `viewport` export** |
| **Icons** | `src/app/favicon.ico` (25.9 KB, 4 entries, first 16×16) and `src/app/opengraph-image.tsx`. **No PWA icons anywhere** |
| **`public/`** | `banners/`, `categories/`, `products/`, plus leftover Next template SVGs (`file`, `globe`, `next`, `vercel`, `window`). **No logo, no app icon, no apple-touch-icon** |
| **Brand colors** | `src/lib/theme/themeConfig.ts` → `primaryColor: "#FD8C23"`, `primaryHoverColor: "#E87916"`, `textOnPrimaryColor: "#FFFFFF"`. `globals.css` → `--background: #ffffff`. **Theme is DB-overridable** via `getThemeConfig()` |
| **Logo** | DB-configurable `siteIdentity.logoUrl` (Cloudinary), with a text+swatch fallback in `Logo.tsx`. Not a static file |
| **Middleware** | `src/middleware.ts`, matcher: `/admin`, `/admin/:path*`, `/api/admin/:path*`, `/reseller`, `/reseller/:path*`, `/profile/:path*`, `/login`, `/register` |
| **Auth** | Better Auth, `baseURL` from env; session via HTTP-only cookie; `tryGetAuthenticatedUser()` in the root layout — **every page render is session-aware** |
| **API routes** | Only two: `/api/auth/[...all]` and `/api/version` |
| **Server actions** | **29 files** with `"use server"` — the dominant mutation surface, all POST |
| **Security headers** | Only `X-Bitoron-Version` / `X-Bitoron-Commit`. **No CSP, no HSTS, no X-Frame-Options** |
| **Images** | No `images` block, no `remotePatterns`; 9 files use `next/image`, 12 use `unoptimized` |
| **Error pages** | `error.tsx`, `not-found.tsx`, three `loading.tsx`. **No offline page** |
| **App shell** | `StorefrontFrame` (client) wraps storefront chrome; `/admin` deliberately bypasses it and ships `AdminShell` |
| **Version endpoint** | `/api/version` already returns `{version, commit}` with `Cache-Control: no-store` — a ready-made update-detection primitive |

## 3. Recommended architecture

**Native service worker + Next 15's built-in `app/manifest.ts`. No PWA library.**

- Manifest via `src/app/manifest.ts` (typed `MetadataRoute.Manifest`, served at `/manifest.webmanifest`).
- Icons + Apple metadata via the existing `rootMetadata()` and a new `viewport` export.
- One hand-written `public/sw.js` (~120 lines) with an explicit **allowlist**, registered by a
  small client component.

## 4. Why this architecture is safest

**A. Native — recommended.** Zero dependencies; no build-plugin interaction with Turbopack;
the entire caching policy is one auditable file. Given that the security requirements here are
strict and unusual, being able to read the whole policy in one screen is worth more than
library conveniences.

**B. `next-pwa` — rejected.** Effectively unmaintained (no meaningful release since 2022, no
official Next 14/15 App Router support). It injects via a **webpack** plugin; this project builds
with `--turbopack`. That is a concrete, unnecessary deployment risk on a production app that was
just verified healthy.

**C. Serwist (maintained `next-pwa` successor) — rejected for Phase 1.** Genuinely maintained and
a reasonable Phase 3 option, but it still adds a build-time plugin and its own Turbopack caveats,
and it optimises for exactly the broad precaching Bitoron must **not** do.

The decisive point: Bitoron's safely-cacheable surface is **very narrow** (hashed static assets and
images). A library's value is managing complex runtime caching — which is precisely what the
security review below forbids. Complexity here buys risk, not benefit.

## 5. Required files to add

| File | Purpose |
|---|---|
| `src/app/manifest.ts` | Web App Manifest (can read DB theme for `theme_color`) |
| `public/sw.js` | Service worker — hand-written, allowlist-based |
| `src/components/pwa/ServiceWorkerRegistrar.tsx` | Client component; registers SW, handles updates |
| `src/app/offline/page.tsx` | Static offline fallback |
| `public/icons/icon-192.png`, `icon-512.png` | Standard icons |
| `public/icons/icon-192-maskable.png`, `icon-512-maskable.png` | Android adaptive icons |
| `public/icons/apple-touch-icon.png` | iOS home screen (180×180) |
| `src/lib/pwa/cachePolicy.ts` + `.test.ts` | Pure allowlist logic, unit-tested |

## 6. Existing files to modify

| File | Change |
|---|---|
| `src/lib/seo.ts` | Add `icons` + `appleWebApp` to `rootMetadata()` |
| `src/app/layout.tsx` | Add `viewport` export (`themeColor`, `viewportFit: "cover"`); mount `ServiceWorkerRegistrar` |
| `src/app/globals.css` | Safe-area padding for standalone (iOS notch) |
| `scripts/run-regression-tests.ts` | Register the cache-policy suite |
| `next.config.ts` | **Only if** `Service-Worker-Allowed` / SW cache headers prove necessary |

## 7. Dependencies to add

**None.** Icon generation is a one-off authoring task, not a runtime dependency.

## 8. Manifest specification

```ts
{
  name: "Bitoron.bd — Grow, Sell & Earn Without Inventory",
  short_name: "Bitoron",
  description: "Zero-investment reselling marketplace for Bangladesh.",
  start_url: "/?source=pwa",
  scope: "/",
  display: "standalone",
  orientation: "portrait",
  theme_color: "#FD8C23",      // from DEFAULT_THEME_CONFIG.primaryColor
  background_color: "#ffffff",  // from globals.css --background
  categories: ["shopping", "business"],
  icons: [ /* see §9 */ ]
}
```

Colors are **taken from existing config, not invented**. Because `app/manifest.ts` may be async, it
can call `getThemeConfig()` so `theme_color` follows an admin theme change — recommended, with the
static default as fallback.

`start_url: "/?source=pwa"` gives install-attribution analytics. `scope: "/"` is required for the
SW to control the whole origin; this is safe **only** because the SW denies by default (§10).

## 9. Icon requirements — **assets are missing**

Required, none of which exist:

| File | Size | Purpose |
|---|---|---|
| `icon-192.png` | 192×192 | Android baseline |
| `icon-512.png` | 512×512 | Splash / store |
| `icon-192-maskable.png` | 192×192 | Adaptive (`purpose: "maskable"`, ~20% safe padding) |
| `icon-512-maskable.png` | 512×512 | Adaptive |
| `apple-touch-icon.png` | 180×180 | iOS, **no transparency** |

**No suitable source asset exists in the repository.** `public/` contains no logo; the site logo is a
DB-configured Cloudinary URL that can change at any time and is therefore unsuitable as a build-time
icon source. `favicon.ico`'s largest entry is far too small to upscale.

**Blocking item:** a square, high-resolution master (≥1024×1024 PNG or SVG) of the Bitoron mark is
needed before icons can be generated. **Not generated — awaiting the master asset.** If none exists,
the fallback is to render the existing `Logo.tsx` treatment (orange `#FD8C23` rounded tile, white
"B") to PNG — visually consistent, but it should be a deliberate brand decision, not my invention.

## 10. Service worker architecture

**Deny-by-default allowlist.** The SW calls `event.respondWith()` **only** for requests matching the
allowlist; everything else is left untouched and goes straight to network as if no SW existed.

Hard bypass, before any matching:

```
if (request.method !== "GET") return;              // all server actions are POST
if (new URL(request.url).origin !== self.origin) return;
if (request.headers.get("accept")?.includes("text/html")) return;  // Phase 1: never cache documents
if (url.pathname.startsWith("/api/")) return;
if (PROTECTED_PREFIXES.some(p => url.pathname.startsWith(p))) return;
```

`PROTECTED_PREFIXES` mirrors the middleware matcher plus the commerce routes:
`/admin`, `/reseller`, `/profile`, `/api`, `/checkout`, `/cart`, `/login`, `/register`, `/wishlist`.

Response-side guard before writing to cache: skip if `!response.ok`, if `response.type === "opaque"`,
or if headers contain `Set-Cookie`, `Vary: Cookie`, or `Cache-Control: private | no-store`.

## 11. Cache strategy table

| # | Category | Cache? | Strategy | Max age | Offline | Invalidation |
|---|---|---|---|---|---|---|
| 1 | `/_next/static/*` (hashed JS/CSS) | ✅ | Cache-first | Until version change | Served | Content-hashed; purged on activate |
| 2 | `next/font` / `public/*.woff2` | ✅ | Cache-first | 1 year | Served | Version-keyed |
| 3 | `public/` images (`/categories`, `/banners`, `/products`) | ✅ | Stale-while-revalidate | 30 days | Served | LRU cap ~60 entries |
| 4 | `/offline` fallback page | ✅ | Cache-first (precached) | Until version change | **Is** the fallback | Version-keyed |
| 5 | Public storefront HTML (`/`, `/products/*`, `/categories/*`) | ❌ | **Network-only** | — | Offline page | — |
| 6 | Product/category JSON | ❌ | Network-only | — | Offline page | — |
| 7 | Cloudinary `res.cloudinary.com` | ❌ Phase 1 | Network-only (cross-origin/opaque) | — | Browser HTTP cache | — |
| 8 | Authenticated / personalized pages | ❌ | **Never intercepted** | — | Offline page | — |
| 9 | `/admin/*` | ❌ | **Never intercepted** | — | Offline page | — |
| 10 | `/reseller/*` | ❌ | **Never intercepted** | — | Offline page | — |
| 11 | `/profile/*` account data | ❌ | **Never intercepted** | — | Offline page | — |
| 12 | `/cart`, `/checkout` | ❌ | **Never intercepted** | — | Explicit "unavailable offline" | — |
| 13 | Orders / wallet / payments | ❌ | **Never intercepted** | — | Explicit message | — |
| 14 | `/api/*` (incl. `/api/auth/*`) | ❌ | **Never intercepted** | — | Network error | — |
| 15 | Server actions (POST) | ❌ | **Never intercepted** (method guard) | — | Network error | — |

### Why public storefront HTML is *not* cached — key security finding

`StorefrontProductService.mapPrismaToProduct(record, includeResellerPricing)` returns **different
pricing for the same URL** depending on viewer role: `profit`, `resellerCost` and `minSellingPrice`
are populated for resellers and zeroed for everyone else. `/products/some-item` therefore has
**role-dependent HTML**. Caching it in the SW's shared, origin-scoped cache would risk serving
wholesale margins to a customer, or stale reseller pricing after logout. Combined with live pricing
and stock, HTML caching is excluded from Phase 1 entirely.

## 12. Authentication & security considerations

| Question | Assessment |
|---|---|
| Could SW scope intercept auth requests? | Scope is `/`, so yes in principle — mitigated by the `/api/` bypass, which covers `/api/auth/[...all]` |
| Could session responses be cached? | No — `/api/*` bypassed, non-GET bypassed, `Set-Cookie` responses rejected |
| Could logout leave stale authenticated content? | **No, because no HTML is cached.** This is the single biggest reason for the Phase 1 restriction |
| Account switching on a shared device? | Safe — only hashed static assets and public images are cached; neither is user-specific |
| Can admin/reseller pages come from cache? | No — prefix bypass plus the blanket HTML bypass |
| POST / server action interception? | Method guard returns early; 29 server-action files are untouched |
| Cache poisoning | Same-origin only; `response.ok` and opaque-response checks |
| Cache key collisions | Default `Request` keying; no `ignoreSearch` |
| HTTPS | Required for SW; production is HTTPS. `localhost` is exempt for QA |
| CSP | **None exists today.** A SW does not require one, but adding `worker-src 'self'` is worth considering later. Not weakening anything that exists |

**No existing security control is weakened.** The middleware, Better Auth session handling, and
RBAC checks are untouched; the SW sits strictly in front of static assets.

## 13. Offline strategy

Deliberately minimal and safe:

- **Available offline:** app shell assets (hashed JS/CSS), fonts, previously-viewed `public/` images,
  and a static `/offline` page.
- **Not available offline:** every HTML document, all API calls, all mutations.
- **Behaviour:** a failed navigation serves `/offline`, which states that Bitoron needs a connection,
  offers Retry, and explicitly notes that **checkout, orders and payments are unavailable offline**.
- **No offline mutation queue.** There is no background-sync or idempotency infrastructure for it, and
  queuing financial writes without it would risk duplicate or lost orders. Explicitly out of scope.

## 14. Update strategy

- Cache names versioned from the existing build stamp: `bitoron-static-${BITORON_BUILD_COMMIT}`.
- `activate` deletes every cache whose name doesn't match the current commit, then `clients.claim()`.
- **No automatic `skipWaiting()`.** With `output: "standalone"` and atomic Hostinger deploys, an
  immediate takeover mid-session can pair a new SW's asset cache with an already-loaded old document,
  producing chunk-load errors. Instead: the new SW waits; `ServiceWorkerRegistrar` detects
  `updatefound` → `installed` and shows a non-blocking "A new version is available — Refresh" toast
  via the existing `ToastProvider`; only then does it `postMessage({type:"SKIP_WAITING"})` and reload.
- `/api/version` (already `no-store`, already returns `commit`) is the natural periodic update check.
- Registration uses `updateViaCache: "none"` so `sw.js` itself is never served stale.

## 15. Install UX

Recommended, deliberately restrained:

- Capture `beforeinstallprompt`, `preventDefault()`, stash the event.
- Show a dismissible bar **only** on storefront routes, **never** on `/checkout`, `/cart`, `/admin`,
  or `/reseller`, and only after meaningful engagement (e.g. second visit or ≥30 s).
- Dismissal persisted in `localStorage` and respected for ≥30 days.
- Hide entirely when `display-mode: standalone` or after `appinstalled`.
- Desktop Chrome/Edge get the same prompt; it is unobtrusive there.

## 16. iOS / Safari considerations

iOS ignores `beforeinstallprompt` and much of the manifest, so only genuinely useful metadata:

| Item | Recommend | Why |
|---|---|---|
| `apple-touch-icon` (180×180) | ✅ | iOS ignores manifest icons |
| `appleWebApp.capable` | ✅ | Enables standalone launch |
| `appleWebApp.statusBarStyle` | ✅ `"default"` | `black-translucent` would push content under the clock |
| `viewportFit: "cover"` + `env(safe-area-inset-*)` | ✅ | Notch/home-indicator; `MobilePurchaseBar` is a fixed bottom bar and **will** collide with the home indicator otherwise |
| `apple-mobile-web-app-title` | ✅ | Home-screen label |
| Splash screens | ❌ | ~20 hand-made images for marginal benefit |

Note: iOS Safari evicts SW caches after ~7 days of non-use — acceptable, since nothing critical is cached.

## 17. Hostinger deployment considerations

- `public/sw.js` is copied verbatim into `.next/standalone`'s served output — **no build step needed**,
  which is exactly why the native approach is low-risk here. A webpack-plugin-based library would have
  to interoperate with Turbopack and the standalone trace.
- Served from `/sw.js` at the origin root → default scope `/`. No `Service-Worker-Allowed` header needed.
- **Must not be long-cached.** If Hostinger/Passenger fronts static files with aggressive caching, a stale
  `sw.js` pins users to an old worker. `updateViaCache: "none"` handles the browser side; verify the
  server side and add `Cache-Control: no-cache` for `/sw.js` in `next.config.ts` headers if needed.
- Node 22.x, root `./`, automatic deploy from `main` — all unaffected.
- Deploys are not perfectly atomic for already-loaded clients; this is the second reason to avoid `skipWaiting`.

## 18. Test plan

**Desktop Chrome** — 1 manifest discovery (DevTools → Application), 2 installability (no warnings),
3 icon rendering incl. maskable preview, 4 standalone launch, 5 SW registration + scope, 6 cache
creation (only `bitoron-static-*`, contents = hashed assets + `/offline`), 7 offline app shell,
8 offline public page → `/offline`, 9 offline dynamic page → `/offline`, 20 SW update (deploy → toast →
refresh → new commit), 22 cache cleanup (old caches deleted), 23 hard refresh, 24 browser restart.

**Security-critical (Chrome)** — 10 login, 11 logout **then inspect CacheStorage: must contain no HTML**,
12 account switching (customer → reseller; confirm no cross-user pricing), 13 customer flow, 14 reseller
flow (verify reseller pricing never appears for a customer), 15 admin flow (confirm `/admin` never in cache),
16 checkout, 17 order creation, 18 product browsing, 19 image loading.

**Mobile Chrome/Android** — install via prompt, home-screen icon (maskable), standalone launch, offline
behaviour, bottom-nav safe area.

**Safari/iOS** — Add to Home Screen, apple-touch-icon, standalone launch, safe-area insets vs
`MobilePurchaseBar`, 7-day cache eviction tolerance.

**Automated** — unit tests for the pure allowlist (`shouldHandle(url, method, headers)`), asserting every
protected prefix, non-GET, `/api/*`, and HTML `accept` header returns `false`.

## 19. Rollback plan

The kill switch matters more than usual: a bad SW persists on clients after the code is reverted.

1. **Phase 1 is additive** — reverting the commit removes the manifest, icons and registrar.
2. **A revert alone is insufficient.** Clients keep the installed SW. Ship a **self-unregistering
   `sw.js`** that calls `self.registration.unregister()` and deletes all `bitoron-*` caches. Keep this
   file drafted in advance.
3. Registration is guarded by an env flag (`NEXT_PUBLIC_ENABLE_SW`), so it can be disabled without a
   code change on the next deploy.
4. Because no HTML or API data is cached, worst-case failure is stale static assets — recoverable by
   hard refresh; it cannot corrupt data or leak user content.

## 20. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| SW persists after rollback | **High** | Pre-drafted unregister worker + env flag (§19) |
| Cross-user pricing leak via cached HTML | **High** | Phase 1 caches no HTML at all (§11) |
| Mixed-version assets from `skipWaiting` | Medium | Wait + user-prompted reload (§14) |
| Stale `sw.js` served by Hostinger | Medium | `updateViaCache: "none"` + explicit no-cache header |
| Stale pricing/stock shown offline | Medium | No dynamic content cached |
| iOS install friction | Low | Documented; no engineering fix |
| Icon master asset missing | **Blocking** | Must be supplied before icons exist (§9) |
| Turbopack/plugin incompatibility | Avoided | No build plugin used |

## 21. Files that WILL NOT be touched

`prisma/schema.prisma` and all migrations · any pricing field or calculation (`cost`, `basePrice`,
`resellerPrice`, `minSellingPrice`, `price`, `compareAtPrice`) · `src/middleware.ts` ·
`src/lib/auth/**` · all 29 `"use server"` action files · `src/app/api/auth/[...all]` ·
checkout / cart / order / wallet / settlement logic · `src/lib/services/storefrontProductService.ts` ·
variant, review, homepage-placement code from `468efe1` / `602e558` · `.env` ·
`AURORA_MIGRATION_DISCOVERY.md`, `BACKUP_RECOVERY_CENTER_PLAN.md`, `CLOUDINARY_PRODUCT_MAPPING_REPORT.md` ·
production database (never contacted).

## 22. Implementation phases

- **Phase 1 — Installable shell (no SW).** Manifest, icons, Apple metadata, viewport/safe-area.
  Delivers installability with **zero caching risk**. Independently shippable.
- **Phase 2 — Service worker (static only).** `sw.js` with the allowlist, registrar, `/offline` page,
  cache-policy unit tests, versioned cleanup, update toast.
- **Phase 3 — Install UX.** `beforeinstallprompt` bar, iOS instructions, dismissal memory.
- **Phase 4 (optional, separate review).** Consider SWR for genuinely public, role-independent
  content — only after a dedicated review proving no role-dependent data is involved.

---

### Recommended Implementation

1. Obtain a square ≥1024×1024 Bitoron master asset *(blocking — nothing suitable exists)*.
2. Generate the six icons into `public/icons/`.
3. Add `src/app/manifest.ts` reusing `#FD8C23` / `#ffffff`.
4. Extend `rootMetadata()` with `icons` + `appleWebApp`; add the `viewport` export.
5. Add safe-area CSS; verify `MobilePurchaseBar` against the iOS home indicator.
6. **Ship Phase 1 and verify installability in production.**
7. Add `src/lib/pwa/cachePolicy.ts` + unit tests (allowlist first, worker second).
8. Add `public/sw.js` and `ServiceWorkerRegistrar` behind `NEXT_PUBLIC_ENABLE_SW`.
9. Add `/offline`; wire the update toast to `ToastProvider`.
10. Run the security-critical tests (10–12) before enabling the flag in production.
11. Draft and keep the unregister worker ready.
12. Phase 3 install UX only after Phase 2 is stable.

### Risk Level

**LOW for Phase 1** (manifest + icons + metadata: additive, no runtime interception, trivially revertible).

**MEDIUM for Phase 2** (a service worker is persistent client-side state; the risk is operational —
rollback and update semantics — not data integrity, since no dynamic content is cached).

Overall staged risk: **LOW–MEDIUM**, contingent on shipping Phase 1 and Phase 2 separately.

### Production Safety

- **No production DB mutation** — production was never connected; `.env` points at `127.0.0.1:5432/bitoron_qa`.
- **No production deployment** — nothing built or pushed.
- **No commits** — working tree unchanged apart from this new untracked file.
- **No pushes** — `origin/main` remains `eff312f`.
- **No source modifications** — discovery was read-only; this document is the only artifact.
