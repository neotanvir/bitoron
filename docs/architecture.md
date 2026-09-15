# Architecture

## Stack

- **Framework:** Next.js 15 (App Router, Turbopack for dev and build)
- **Language:** TypeScript (strict mode)
- **UI library:** React 19
- **Styling:** Tailwind CSS 4 (`@theme inline` tokens in `globals.css`)
- **Icons:** lucide-react
- **Linting:** ESLint 9 (`eslint-config-next`)
- **Package manager:** npm

## Folder structure

```
src/
  app/            App Router routes, root layout, global styles
    layout.tsx    Root layout: fonts, skip link, AnnouncementBar, SiteHeader, NavBar, <main>
    page.tsx      Homepage route — composes src/components/home/* sections
    globals.css   Tailwind import + design tokens (@theme inline)
  components/
    ui/           Generic, page-agnostic building blocks (Button, Container, ...)
    layout/       Site chrome used on every route (header, nav, search, ...)
    home/         Sections specific to the homepage route
  data/           Static/mock data (home.ts, navigation.ts) — stand-in for the future API
  lib/            Framework-agnostic helpers and shared types (format.ts, types.ts)
public/           Static assets served as-is
docs/             Project documentation (this folder)
```

Import alias `@/*` resolves to `src/*` (see `tsconfig.json`).

As new routes are added (product listing, product detail, cart, checkout,
account, reseller dashboard, admin), each should get its own folder under
`src/app/` following the same pattern: a route-specific `components/<route>/`
folder for sections that don't belong in `ui/` or `layout/`.

## Component hierarchy

```
RootLayout (app/layout.tsx)
├─ AnnouncementBar        (layout/)
├─ SiteHeader             (layout/)
│  ├─ Logo
│  ├─ SearchBar
│  └─ HeaderActions
├─ NavBar                 (layout/)
│  └─ CategorySidebar
└─ <main> — route content
   └─ Home (app/page.tsx) — current only route
      ├─ Hero
      ├─ FeatureStrip
      ├─ TopCategories
      ├─ TrendingProducts
      │  └─ ProductCard (× N)
      │     ├─ PlaceholderArt   (ui/)
      │     └─ RatingStars      (ui/)
      ├─ StatsBanner
      ├─ HowItWorks
      ├─ Testimonials
      ├─ CtaBanner
      └─ TrustBadges
```

`ui/` components (`Button`, `Container`, `IconCircle`, `SectionHeading`,
`PlaceholderArt`, `RatingStars`) are the shared primitives; every `home/` and
future route section is expected to compose from them rather than
reintroducing raw Tailwind markup for the same patterns.

## App Router architecture

- Single root layout (`app/layout.tsx`) renders global chrome (announcement
  bar, header, nav) around `{children}`, so every future route automatically
  gets the same shell.
- The homepage (`app/page.tsx`) is a Server Component that only composes
  section components — no data fetching or state at this level.
- Individual sections are Server Components by default; only components that
  need interactivity are marked `"use client"` (e.g. `ProductCard`, for its
  wishlist toggle state).
- There is no data-fetching layer yet — sections import static arrays from
  `src/data/`. When real data arrives (Phase 3), the intent is for
  Server Components to fetch server-side (via Prisma or route handlers), with
  `"use client"` boundaries pushed down to only the interactive leaf
  components, not whole pages.

## Data flow

Today: `src/data/*.ts` → typed with `src/lib/types.ts` → imported directly by
section components → rendered. There is no network request, cache, or
revalidation involved.

Future (Phase 2/3): `src/data/*` is replaced by real data sources —
Server Components calling Prisma directly for reads, and route handlers
(`src/app/api/**/route.ts`) or Server Actions for writes (cart, checkout,
auth). Client components that need live data (cart contents, wishlist,
reseller wallet balance) should fetch through the API layer documented in
`api.md`, not talk to Prisma directly.

### Product detail presentation layer

The detail page composes a catalog-derived `ProductDetail` (from
`src/data/productDetails.ts`) with storefront-only *presentation content*
(variants, FAQs, delivery copy, reseller kit) that is **not** part of the
catalog seed and is **not** managed by the Admin CMS. This content lives in
`src/data/productDetailContent.ts` as an explicit `Record<slug,
ProductDetailContent>` (authored entries for representative products + a
neutral `defaultContent` fallback) with `getContent(slug)` as the single seam
to swap for CMS data later. Variants are real names per product — never
inferred from tone or category. Types (`VariantGroup`, `FaqItem`,
`MarketingAsset`, `DeliveryInfo`, `ResellerContent`, `ProductDetailContent`)
and the pure profit/commission helpers live in `src/lib/productDetail.ts`.

```
ProductDetailPage (app/products/[slug]/page.tsx) — Server Component
├─ JSON-LD (Product / Offer / AggregateRating)
├─ Breadcrumb
├─ grid (50/50 on lg)
│  ├─ ProductGallery            (client: zoom, lightbox, swipe, thumbnails)
│  └─ sticky info column
│     ├─ ProductMeta            (category, title, brand, rating+sold)
│     └─ PurchasePanel          (client orchestrator)
│        ├─ ProductPricing
│        ├─ VariantSelector     (client: radiogroup swatches/pills)
│        ├─ DeliveryInfo        (server: stock, ETA, COD, low-stock)
│        ├─ QuantitySelector    (ui/)
│        ├─ CouponInput         (client: code + copy)
│        ├─ ResellerKitPanel    (client: purchase price, MSP, editable selling
│        │                       price, live profit, assets, caption, share —
│        │                       reseller/admin only, above Buy Now)
│        └─ ProductActions      (client: Buy/Cart/Wishlist/Share)
│           └─ ShareActions     (client: native share + deep links)
├─ ProductTabs                  (client: Description/Specs/Reviews/FAQ)
│  ├─ ProductDescription
│  ├─ ProductSpecifications
│  ├─ ProductReviews
│  └─ FaqAccordion              (native <details>)
└─ RelatedProducts
```

## UI philosophy

- Mobile-first, responsive by default; an extra `xs: 480px` breakpoint is
  defined in `globals.css` for phone-width tuning below Tailwind's default `sm`.
- Rounded, soft-shadow, card-based visual language (`rounded-2xl`,
  `hover:shadow-lg`) consistent with the reseller/marketplace tone.
- Motion is used for affordance (hover scale, transitions) but respects
  `prefers-reduced-motion` globally (see `globals.css`).
- Accessibility is treated as a default, not an add-on: skip-to-content link,
  `aria-pressed`/`aria-label` on icon-only controls, visible focus rings via
  `focus-visible:outline`.

## Reusable component strategy

- Anything used by more than one section, or that encodes a repeated visual
  pattern (a button style, a card shell, a rating display), belongs in
  `components/ui/`, not copy-pasted into each section.
- Route-specific sections (`components/home/`, and future
  `components/product/`, `components/checkout/`, etc.) compose `ui/` and
  `layout/` primitives; they should not contain one-off style variants that
  duplicate an existing `ui/` component.
- Shared types for reusable data shapes live in `src/lib/types.ts`; new
  domain types (product detail, cart, order) should extend this file rather
  than being declared inline in components.
- Formatting/presentation helpers (e.g. `formatTaka` in `src/lib/format.ts`)
  belong in `src/lib/`, not duplicated per component.

## Deployment workflow

- **Source of truth:** GitHub repo [`neotanvir/bitoron`](https://github.com/neotanvir/bitoron), `main` branch.
- **Production target:** Hostinger Web Apps, connected directly to that repo via GitHub integration.
- **Flow:** push to `main` → Hostinger clones `main` into a build workspace →
  runs `npm install && npm run build` → promotes the build output to the
  Node.js app root → served via Passenger (Node 22).
- No manual upload/packaging step exists or is planned. See `deployment.md`
  for the verification history of this setup.
- Practical implication: this repo (`.builds/last-source`) is itself a build
  snapshot Hostinger produced from `main` — real changes must be committed
  and pushed to GitHub, not edited here and expected to deploy.

## Backup & recovery

Application-database backup, verification, offsite copies, retention, alerts and the gated restore
live in `src/lib/backup/` (engine, no Next.js imports except `serverDeps.ts`/`authz.ts` wiring),
`src/app/actions/admin/backupActions.ts` (SUPER_ADMIN server actions),
`src/app/api/internal/backups/*` (token-protected scheduler/monitoring endpoints) and
`src/components/admin/backup/*` (Center UI). Because each deploy promotes a fresh build into the app
root, backups must be stored via `BACKUP_STORAGE_DIR` outside that directory. Full design and runbook:
[`PRODUCTION_BACKUP_RECOVERY.md`](./PRODUCTION_BACKUP_RECOVERY.md).

## Future backend architecture

Planned for Phase 3 onward (see `roadmap.md` and `database.md`):

- **ORM:** Prisma, against a relational database (Postgres recommended).
- **API layer:** Next.js route handlers under `src/app/api/**` (documented
  prospectively in `api.md`), plus Server Actions for form-style mutations
  (checkout, profile updates) where a full REST endpoint isn't needed.
- **Auth:** session- or JWT-based auth distinguishing at least three roles —
  customer, reseller, admin — gating dashboard routes and API handlers.
  Exact provider/strategy is an open decision (see `database.md` and
  `CLAUDE.md` open questions).
- **File storage:** product images currently have no home; a storage bucket
  (S3-compatible) will be needed before `product_images` (see `database.md`)
  can hold real uploads instead of placeholder art.
