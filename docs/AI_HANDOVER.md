# Bitoron.bd — Architecture Handover

> **How the project is built.** Architecture, security rules, project map,
> forbidden zones, and key technical decisions. NO task status — that lives
> in `docs/ai/CURRENT_WORK.md` and `docs/ai/TASK_BOARD.md`. Agent working
> rules live in `docs/ai/PROTOCOL.md`.

Last architecture update: 2026-08-21 (BTR-007.1)

## Stack

- Next.js 15 (App Router, Turbopack) · React 19 · TypeScript 5
- Tailwind CSS v4 (CSS-first `@theme` in `src/app/globals.css`; tokens:
  `primary` orange scale, `accent`, `ink` grays — note: some `ink-*`
  shades used in components are undefined in the theme)
- Prisma 6 + Supabase Postgres · better-auth (roles: SUPER_ADMIN, ADMIN,
  MANAGER, RESELLER, CUSTOMER via `UserRole` join table)
- Cloudinary media (`src/lib/media/*`, provider registry) · Hostinger SMTP
- Deployment: GitHub `main` → Hostinger Web App (push auto-deploys, ~1–3 min)
- Docs: `docs/deployment.md`, `docs/architecture.md`, `docs/database/`

## Settings & CMS storage (SystemSetting-first policy)

Key-value JSON table `SystemSetting` (`prisma/schema.prisma`), lazily
upserted on first admin save — **new settings need no migration**.
Pattern: `src/lib/homepage/cmsSettings.ts` (safe getter with defaults →
trim+upsert setter → role-guarded audited server action →
`revalidatePath`).

Keys in production: `site_footer_contact_info`, `site_identity_info`
(storeName/tagline/logoUrl — BTR-009/010), `homepage_testimonials`,
`homepage_statistics`, `homepage_promo_banners`,
`homepage_sec_featured_categories`, `delivery_charges`,
`reseller_default_security_deposit`, `reseller_profit_clearance_days`,
`order_notification_receiver_emails`.

Known gap: homepage section metadata (title/subtitle/visibility/order/
schedule) is localStorage-mock only (`bitoron.admin.v5`,
`src/lib/admin/store/*`) — the storefront never reads it (BTR-011 scope).

## Storefront chrome data flow (hydration-safe pattern)

Server `RootLayout` fetches (auth user, footer contact, site identity) →
props → client `StorefrontFrame` → `AnnouncementBar` (phone prop —
BTR-008), `SiteHeader`/`SiteFooter` → `Logo` (name/tagline/logoUrl —
BTR-009/010, image via `next/image unoptimized` with empty-URL and
`onError` wordmark fallbacks). Never fetch in client chrome components —
the 4253353 hydration crash is the anti-example.

## Media

`MediaLibraryModal` (`src/components/admin/media/`) returns full
`MediaAsset` (`.url`); reusable from any admin form (see
TestimonialsEditor / SiteIdentityForm). Uploads: server actions →
Cloudinary folder `bitoron/media` (products: `bitoron/products/…` via
`ensureProductMediaFolder`). Asset deletion protects `ProductImage`
references only — settings-held URLs (logo, banners) are unprotected;
storefront fallbacks cover breakage.

## Rendering conventions

- Remote/admin URLs: `<Image unoptimized>` (promo banners, avatars,
  product images). Do NOT copy `CustomerDashboardClient`'s missing
  `unoptimized`. No `images.remotePatterns` config exists — keep it that
  way until deliberately changed.
- Chrome/client-boundary rule: storefront chrome is inside the client
  `StorefrontFrame`; adding state to chrome components is safe, but never
  introduce client-side fetching there.

## Known caveats (unresolved, deliberate)

- `/api/version` **hardcodes** `v0.3.0/6f784a8` — unreliable until BTR-012.
- `/contact` page still has a hardcoded placeholder phone
  (`src/app/contact/page.tsx`).
- `public/logo.svg` does not exist (admin placeholder only); logo is
  DB-driven via Media Library since BTR-010.
- Statistics copy on the homepage (10,000+ resellers / 5,000+ products)
  is marketing content, not live data.

## Forbidden zones (OWNER approval required — see PROTOCOL §7)

Payment · wallet/ledger · orders · courier · authentication/RBAC ·
Prisma schema (migrations) · homepage CMS data structures ·
StorefrontFrame hydration logic.

## Key technical decisions log

- **BTR-008**: helpline reads `site_footer_contact_info` (one source for
  header + footer).
- **BTR-009**: store identity in `site_identity_info` SystemSetting; admin
  forms are prop-driven server-fetched (no load race); default store name
  cased `BITORON.BD` so fallback matches the historic static logo.
- **BTR-010**: logo image via existing Media Library (`bitoron/media`),
  `next/image unoptimized`, two-layer wordmark fallback; storefront bundle
  verified unchanged.
- **BTR-007.1**: AI protocol + document responsibility separation; all
  audit/plan reports live in `docs/ai/reports/`.
