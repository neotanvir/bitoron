# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/), and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Production-grade Backup & Recovery (`docs/PRODUCTION_BACKUP_RECOVERY.md`). Backups are now real,
  psql-restorable SQL dumps of the application schema produced by the app itself (no `pg_dump`
  binary needed on the server), from one read-only snapshot, with a metadata-only manifest, atomic
  0600 files and a database lease lock against concurrent runs. Verification checks the exact
  backup's SHA-256, gzip, framing, structure and schema completeness; only **RECOVERABLE** /
  **RESTORE_TESTED** backups can be restored (a failed trial restore demotes a backup to VERIFIED
  until a later trial succeeds). Adds a rolled-back trial restore, conservative
  daily/weekly/monthly retention (opt-in, disabled by default), verified Hostinger SFTP copies (remote size + SHA-256, result
  recorded per backup), email alerts for failed/stale/offsite-failed backups, and token-protected
  `/api/internal/backups/scheduled` and `/api/internal/backups/health` endpoints for an external
  daily scheduler. Restores are staged and swapped in one PostgreSQL transaction (Supabase-managed
  schemas untouched), gated by a verified emergency backup, an email code bound to requester,
  session, request, backup and operation, atomic claims, expiry, and post-restore health checks;
  every stage is written to an append-only external log. Real restores stay disabled until
  `BACKUP_RESTORE_ENABLED=true`. Additive migration `20260915120000_backup_recovery_production_grade`.
- Project documentation: `roadmap.md`, `architecture.md`, `database.md`,
  `api.md`, `ui-guidelines.md`, this changelog, and `CLAUDE.md`.
- Product Listing page (`/products`): sidebar filters (category, brand, price,
  availability, rating), sort, grid/list toggle, static pagination, reusable
  `Breadcrumb`, `EmptyState`, and `Skeleton` primitives.
- Product Details page (`/products/[slug]`): image gallery with thumbnails,
  meta, pricing, the Bitoron reseller profit card, quantity selector, Buy Now
  / Add to Cart, reused wishlist, description, specifications, and related
  products — all on static mock data. Business logic in `lib/productDetail.ts`.
- Premium Product Details upgrade (`/products/[slug]`): hover-zoom image
  gallery with fullscreen lightbox (Esc/arrows/swipe/dots, focus trap,
  mobile swipe, hides navigation for single-image products), sticky 50/50
  info panel, accessible variant selector (color swatches + size pills with
  per-option stock), delivery/stock messaging, coupon code with copy, and
  Buy Now / Add to Cart / Wishlist / Share actions. Below the fold:
  accessible tabs (Description / Specifications / Reviews / FAQ) with a
  native-`<details>` FAQ accordion, a Reseller Kit panel (editable selling
  price with live profit, commission, downloadable marketing assets, editable
  Facebook caption, WhatsApp/Messenger/Facebook share), and related products.
  Presentation content (variants, FAQs, delivery, reseller kit) lives in a
  storefront-only `src/data/productDetailContent.ts` layer keyed by slug —
  explicit, deterministic, no tone/category inference — with `getContent()`
  as the single seam to swap for CMS data. Share deep-links in
  `src/data/product-share.ts`. SEO expanded with OpenGraph, Twitter, canonical,
  and Product/Offer/AggregateRating JSON-LD. No Admin, catalog-seed, schema,
  or dependency changes.
- Shopping Cart foundation: cart domain model and pure operations
  (`src/lib/cart/`), `CartProvider`/`useCart` context, `localStorage`-backed
  storage adapter behind a `CartStorage` interface, cart drawer, cart page
  (`/cart`), empty-cart state, and cart summary. Header cart button opens the
  drawer with a live item count; Add to Cart is wired on listing/related cards
  and the product-details buy box.
- Checkout foundation: mock multi-step flow (`/checkout`) with progress
  indicator, contact + shipping forms with validation, delivery and payment
  method selectors, coupon code UI, and an order summary — plus an order
  confirmation page (`/checkout/success`). Business logic and validation-ready
  models live in `src/lib/checkout/`; delivery/payment gateways (Cash on
  Delivery enabled; SSLCommerz and Stripe declared but disabled) are modeled to
  be pluggable. No real payment processing, auth, or backend.
- Authentication foundation: mock auth module (`src/lib/auth/`) behind an
  `AuthClient` interface so Better Auth / NextAuth can replace it without UI
  changes. `AuthProvider`/`useAuth`, `ProtectedRoute`, and `GuestOnly` helpers,
  a reusable validation layer, and auth pages under `src/app/(auth)/` — Login,
  Register, Forgot Password, Reset Password, Verify Email — with reusable
  `AuthLayout`, `AuthCard`, `AuthHeader`, `AuthForm`, `PasswordField`,
  `SocialLoginButtons` (UI only), and `RememberMeCheckbox`. Session persists via
  a `localStorage` storage adapter. Checkout is now gated: guests are sent to
  Login and returned to their destination after signing in. No database, real
  API, or password storage.
- Database foundation (Prisma-ready, not connected): persistence-agnostic
  TypeScript domain models for all 22 entities plus supporting join/ledger
  tables (`src/lib/database/`), a matching Prisma schema draft
  (`prisma/schema.prisma`, PostgreSQL, `Decimal` money, cuid ids, no
  migrations), repository **interfaces** only (`src/lib/repositories/`) so
  services depend on abstractions, and design docs under `docs/database/`
  (overview, decision record, ERD). No database client, migrations, or UI
  changes.
- Admin dashboard foundation (`/admin`): responsive shell (sidebar + topbar),
  dashboard home (stat cards, revenue summary, recent orders/customers, low
  stock, notifications), and management pages for Products, Categories, Brands,
  Orders, Customers, Resellers, Wallets, Withdrawals, Coupons, and Reviews.
  Pages are server components that consume the **repository interfaces** from
  `src/lib/repositories` via an in-memory mock container (`src/lib/admin`) — no
  Prisma or database. Reusable admin components (`DataTable`, `StatCard`,
  `Pagination`, `SearchBar`, `FilterBar`, `ActionMenu`, `ConfirmDialog`, plus
  `Badge`/widgets) and admin-only route protection via `AuthProvider`. Read-only
  (no CRUD yet).

- Product Management Foundation (`/admin/products`): full list/detail/create/edit
  flow on top of the existing admin dashboard. List page adds search, status/
  category/brand filters, bulk row selection with a disabled bulk-action bar
  (Activate/Archive/Delete placeholders), and a per-row delete confirmation
  dialog. Detail page (`/admin/products/[id]`) shows price/cost/profit, stock,
  rating, and description. Create (`/admin/products/new`) and Edit
  (`/admin/products/[id]/edit`) pages share one reusable `ProductForm`
  (name, slug — auto-derived from name until manually edited, SKU, brand,
  category, cost price, selling price, a computed read-only reseller profit,
  status, stock, a mock image uploader, description, and SEO title/description).
  New reusable components: `ProductTable`, `ProductForm`, `ProductImageUploader`,
  `ProductStatusBadge`, `ProductToolbar`, `ProductDetailActions`,
  `ProductsAdminClient` (`src/components/admin/products/`). New data layer
  (`src/lib/admin/products/`: types, constants, slug helper, and view-model
  queries) consumes the **repository interfaces only** — no Prisma, no real
  database. Wired the previously-unused `ProductVariantRepository`/
  `InventoryRepository` interfaces into the mock container so SKU/stock have a
  real (mock) source per product's default variant, per
  `docs/database/decisions.md` #8. UI-only: form submission validates locally
  and stops there, and the delete dialog's "Confirm" does not call a
  repository mutation — mock repositories still reject create/update/delete.
  SEO title/description are edited in the form but not yet backed by any
  domain model field (see Prisma integration notes below).

- Demo content & visual assets: a unified static demo catalog in
  `src/data/catalog/` — **102 products** across all 9 storefront categories,
  14 brands, and 30 demo customers. Every product carries a unique name,
  brand, SKU, cost/selling price, derived discount and reseller profit, stock
  and reorder level, rating, review count, units sold, a hand-written selling
  paragraph, product-specific specifications, and 4 image references.
  Deterministic review seed (`src/data/catalog/reviews.ts`) generates 3–6
  reviews per product whose ratings cluster around that product's average, a
  slice of which stay `PENDING`/`REJECTED` so the admin moderation screen has
  something to act on. Added `scripts/generate-demo-images.mjs`, which
  generates **408 product images** (4 per product), 9 category thumbnails, and
  3 promotional banners as self-contained SVG into `public/` — no network
  access, no external assets, no licensing constraints. New `ProductImage`
  primitive, a `PromoBanners` homepage strip, and a `ProductReviews` section on
  the product detail page.

- Advanced Search: a reusable, catalog-agnostic search module (`src/lib/search/`
  — `scoring`, `engine`, `provider`, `recentSearches`) with keyword matching,
  fuzzy/typo tolerance, field-weighted result scoring, and match highlighting,
  behind a swappable `SearchProvider` interface (mock catalog today; Prisma /
  Meilisearch / Algolia later). Header search is now a live combobox
  (`src/components/search/`) with a typeahead dropdown, product matches, recent
  (localStorage) and popular searches, full keyboard navigation, and ARIA
  combobox semantics. The Product Listing page is now **URL-driven** (`/products?q=`
  is the results page): filter/sort/search state derives from the query string
  and every interaction writes back to it (shareable, bookmarkable, back-button
  friendly). Keyword ranking runs through `@/lib/search`; facet filtering/sorting
  reuse the existing `productFilters` pipeline (new `relevance` sort). No backend.

- Admin content-management center: the admin dashboard is now a working CMS
  backed by a client-side store (`src/lib/admin/store/`) — a React
  Context + reducer seeded from the shared mock data, persisted to `localStorage`,
  and exposed through a typed `useAdminService()` seam that a Prisma/API backend
  replaces without touching any component. **Products are fully editable**
  (create / edit / delete / bulk status + delete; title, slug, SKU, brand,
  category, status, cost/selling/compare-at price, stock, reorder level, images,
  description, SEO) via the reusable `ProductForm` wired to the store. New CRUD
  managers for **Categories** and **Brands** (create/edit/delete, reorder) and
  **Users** (`/admin/customers`: create/edit/delete, role, suspend/reactivate).
  New **Homepage** manager (`/admin/homepage`): reorder, show/hide, and schedule
  13 section types (Hero, Promotional Banners, Flash Sale, Featured Categories,
  Trending / New Arrivals / Best Sellers, Featured Collections, Brand Showcase,
  Promotional Blocks, Testimonials, Newsletter, FAQ) with a per-section content
  editor for every banner/image/title/description/button/link and product/
  category/brand picker. New **Settings** page (`/admin/settings`): store
  identity, contact, localization/shipping, social links, checkout feature
  toggles, and a reset-to-demo-data control. Shared form primitives
  (`src/components/admin/form/`) and a reusable `Modal`. Toasts confirm each
  action. Still no database or real uploads (image previews are session-only).

- Admin pre-deployment QA pass: **isolated admin layout** — the storefront
  chrome (announcement bar, header, search, cart, nav, footer) no longer renders
  under `/admin`; a `StorefrontFrame` gates it to storefront routes only.
  **Inline admin auth** — `/admin` shows an admin sign-in screen when there's no
  session and the dashboard when there is (no separate login URL); logout returns
  to the `/admin` login. **Role hierarchy + RBAC** (`src/lib/admin/rbac.ts`):
  Super Admin, Admin, Manager, Reseller, Customer, with `resolveAdminRole`,
  permission helpers, and a `useAdminRole` hook; the current role is shown in the
  topbar. **Order management** is now store-backed with a **Create/Edit Order**
  form (customer or guest, multiple products with qty/price/discount, shipping,
  courier, payment method/status, order status, order source, address, internal
  notes) and role-based permissions (Managers can't delete completed orders).
  New **Courier** placeholder module. **Dashboard date-range filter** — a
  reusable Meta-Ads-style `DateRangePicker` (Today, Yesterday, Last 7/30 Days,
  This/Last Month, Last 6/12 Months, Custom) that recomputes metrics with
  period-over-period deltas from store orders. **Registration** now requires a
  validated phone number, persisted on the user model and editable in Admin →
  Users. Fixed the mobile sidebar (reliable `hidden lg:flex` drawer instead of
  the no-op Tailwind v4 translate) so it never overlaps content.

- QA pass & storefront completion: fixed the `Button` primitive to use
  `next/link` for internal `href`s (client-side navigation instead of full page
  reloads); made the product-listing pagination functional and URL-driven
  (`/products?page=N`, 12 per page) instead of a static placeholder; removed
  dead code (the orphaned `lib/admin/products/queries.ts` view-model layer, the
  unused `getDashboardStats`, and the unused admin `ProductDetail` type). Added
  a site-wide storefront **footer** (Shop / Company / Contact columns, socials,
  legal links) and resolved every previously-broken storefront link by adding
  the missing pages — **/categories** (grid) and **/categories/[slug]** (which
  reuses the listing's category filter), **/become-a-reseller**, **/pricing**,
  **/about**, **/contact**, **/blog**, **/wishlist**, **/terms**, and
  **/privacy** — each with its own `Metadata`. The admin area remains fully
  isolated (no footer/storefront chrome).

- Reseller pricing architecture: `Product` gained `resellerPrice` (nullable —
  what Bitoron charges a reseller, falling back to `cost` when unset),
  `ProductVariant.resellerPrice` (same nullable-override pattern as
  price/cost), and `isAvailableForCustomers`/`isAvailableForResellers`
  booleans (both default `true`, so every existing product stays exactly as
  purchasable as before). Admin product form gained matching fields:
  "Reseller Purchase Price" and the two availability toggles.

### Changed
- Less JavaScript runs before the page is usable. The Better Auth browser SDK
  (~15 KB gzipped) was imported at module scope by `AuthProvider`, so every
  visitor — including a guest who never signs in — downloaded and parsed it
  before first paint, even though the only mount-time use of it was a
  `localStorage` read. It now loads on the first auth action and is warmed
  during idle time, so signing in is not slower. The cart drawer's panel and
  the PWA install sheet, neither of which renders anything until the visitor
  acts, likewise moved into chunks fetched on demand.

  Together this removes **17 KB (7%) of the JavaScript requested in the first
  2.5 seconds** and drops First Load JS from 237 kB to 220 kB on every route.
  Measured honestly, in a controlled A/B of 12 runs per variant on a
  Lighthouse mobile profile: **TBT improved about 5%** (364 → 343 ms fast
  profile, 335 → 319 ms slow profile) and **LCP/FCP did not improve
  materially** (LCP −40 ms on Slow 4G, −2 ms at 0.9 Mbps — both inside
  run-to-run noise). The remaining critical-path JavaScript is roughly half
  React/Next framework code, which is why shaving application bytes no longer
  moves LCP. Auth, cart and install behaviour are unchanged.
- The homepage hydrates only the products its four rails actually display,
  instead of loading the whole catalog and discarding roughly three quarters of
  it. The rail membership lists (already cached) name the ids, and one scoped
  query fetches exactly those, applying the same publication and channel filter
  as before — so which products appear, in what order, and with what live stock
  and per-viewer pricing are all unchanged.
- Star ratings are drawn with one CSS-masked element per row instead of ten
  inline SVG icons, removing roughly 6 KB of markup per product card (the
  homepage served ~250 KB of star SVGs). They look the same; the partial-star
  fill is now measured against the stars themselves, so it stays correct when
  a parent stretches the rating (e.g. testimonial cards).
- Reseller order creation and the reseller catalog now resolve a reseller's
  cost as `resellerPrice ?? cost` (variant override first, then product),
  instead of the platform's raw `cost` — so reseller profit reflects what
  they actually pay Bitoron, not Bitoron's own internal cost. Server-side
  only; client-submitted cost/MSP values were never trusted before this
  change either. The customer storefront and reseller panel now also filter
  out products with `isAvailableForCustomers`/`isAvailableForResellers` set
  to `false`, respectively.
- Storefront and admin now project the **same** catalog seed. Previously
  `src/data/products.ts` (storefront) and `src/lib/admin/mockData.ts` (admin
  repositories) held two independently hand-written product lists that had
  already diverged; both are now derived from `src/data/catalog/`, so the shop
  and the admin panel can no longer disagree about what is in the catalog.
  Repository interfaces, component APIs, and business logic are unchanged —
  only the data behind them.
- Product artwork replaced the repeated `PlaceholderArt` gradient tiles with
  varied per-product images on cards, the product gallery, category
  thumbnails, and the admin product table/detail.
- Homepage "Trending" products are now derived from the catalog (top 12 by
  units sold) instead of a separate hand-maintained list.
- Admin low-stock dashboard widget is derived from seeded inventory rather than
  hand-listed, so it always agrees with the stock shown on product pages.
- `Product` (storefront type) gained `sku`, `stock`, and `images`;
  `GalleryImage` gained `src`/`alt`; `Category` (navigation) gained an optional
  `image`. All additive.
- `DataTable`'s `Column.header` is now `ReactNode` (was `string`), so a column
  header can hold the product table's "select all" checkbox. Backward
  compatible — every existing caller already passes a plain string.
- Modularized the product listing architecture: split `lib/types.ts` into
  per-domain type modules, extracted pure filter/sort logic (URL-search-param
  serialization ready), decomposed `ProductCard` into composable subcomponents,
  and deduped the filter/toolbar/drawer UI. No behavioral or visual change.
- Moved `QuantitySelector` to `src/components/ui/` as a self-contained, reusable
  control (unique label id, `min`/`max`/`showLabel` props) shared by the
  product-details buy box and cart rows.
- Header cart control is now a drawer trigger with a real item-count badge
  (previously a static link showing `0`).
- Moved `TextField` to `src/components/ui/` so it is shared by the checkout and
  auth forms; header account control now reflects auth state (name + logout when
  signed in, login link otherwise).
- **Checkout is now single-page** (`/checkout`, `CheckoutClient.tsx`): the
  3-step wizard and its progress indicator are gone — Contact, Shipping
  Address, Delivery, and Payment all render on one scroll, with a single
  submit-time validation pass that scrolls to the first invalid field.
  Mobile gets a sticky bottom bar showing the running total; desktop keeps
  the sticky order-summary sidebar. Removed the now-unused `CheckoutProgress`
  component and the `localStorage`-based delivery-config reader.
- **Delivery charges are now dashboard-adjustable**
  (`/admin/settings/delivery`): admins edit the Dhaka City, Dhaka Peripheral,
  and Outside Dhaka fees (defaults ৳70 / ৳100 / ৳130), stored in
  `SystemSetting` (key `delivery_charges`) as the single source of truth —
  no more hardcoded rates. Checkout shows the live rate for display, and the
  server independently re-resolves the fee from the customer's address at
  order-creation time (`submitStorefrontOrderAction`); the client-displayed
  amount is never trusted for the charged total. The old 3-zone charge
  inputs on the main Settings page were replaced with a link to the new
  page; the ETA text fields and same-day toggle there are unchanged.
- Coupons applied at checkout are now validated against the real `Coupon`
  table (new `validateCouponAction`, backed by a shared `resolveCoupon`
  helper also used at order-creation time) instead of a hardcoded
  client-side coupon list — a code that "applies" during checkout is now
  guaranteed to still be honored when the order is placed.
- Order creation is now idempotent: a client-generated key is threaded
  through to `Order.idempotencyKey` (a unique column that existed in the
  schema but was previously never populated). A retried or double-submitted
  checkout — whether caught before the request or racing past that check —
  returns the order already created instead of creating a duplicate or
  double-deducting inventory.

### Security
- Restore authorization hardening (restores remain disabled in production): authorization codes are
  stored as HMAC-SHA256 with a key derived from the server secret (a leaked row can no longer be
  brute-forced offline); a restore can only be requested by a SUPER_ADMIN with a verified email from
  a session signed in within 12 hours (`BACKUP_RESTORE_SESSION_MAX_AGE_MINUTES`); the owner and other
  SUPER_ADMINs get a code-free "restore requested" alert; up to 5 code attempts per request (was 3;
  codes stay 8 digits, 10 minutes); every finished request leaves a `RESTORE_AUTHORIZATION_TRAIL`
  audit record that survives the restore; audit rows now record the request IP and browser.
- Changing a user's email in the admin user editor now resets `emailVerified`/`emailVerifiedAt`
  (for every account, including SUPER_ADMINs and self-edits) and is audited
  (`USER_EMAIL_VERIFICATION_RESET`, without the addresses). Previously an edited address kept the old
  "verified" status, which would have let verified-email-only flows such as restore codes reach an
  unproven inbox. Name/phone/role edits and re-saving the same address keep verification.

### Fixed
- Backup and restore outcome alerts (backup failed/stale, restore completed/failed/health checks
  failed) no longer go to **suspended or inactive** SUPER_ADMINs when `BACKUP_ALERT_EMAILS` is unset —
  the SUPER_ADMIN fallback now includes only ACTIVE accounts, matching the "restore requested" alert.
- The `RESTORE_AUTHORIZATION_TRAIL` now keeps the "restore requested" alert delivery counts
  (`recipientsNotified`, `recipientsFailed`, `skipped`) on its `REQUEST_ALERT_SENT` /
  `REQUEST_ALERT_FAILED` events. Previously only the event name survived a full restore, which
  replaces the per-recipient `EmailLog` rows. No addresses or message content are stored; alert
  behaviour is unchanged (best-effort, requester excluded, never blocks a restore).
- A restore's `restoreCommittedAt` now records when the restore actually committed. It used
  PostgreSQL `now()`, which is frozen at the start of the restore transaction, so it showed the
  start of a (possibly minutes-long) load; a staging rehearsal recorded 12:26:52 for a commit at
  12:35:21. `startedAt` is unchanged.
- A database restore now refuses to start (before anything is dropped) when the live database
  contains an application table or standalone sequence that is not in the selected backup, instead
  of silently dropping it. Restores remain disabled in production.
- Backup & Recovery Center no longer reports JSON-only backups as "Verified" or offers to restore
  them; `pg_dump` failures are no longer swallowed; re-verification can no longer fall back to a
  different ("latest") backup; failed backups now appear in history; the Hostinger offsite status
  reflects real upload results instead of the mere presence of two variables (and the
  `HOSTINGER_SFTP_USER`/`USERNAME` mismatch is resolved); restore authorization no longer returns the
  code hash/salt to the browser, can no longer be used from another session or by another
  SUPER_ADMIN, and can no longer be started twice; stuck requests expire; the JSON data snapshot
  containing password hashes and session tokens is retired (legacy files are left untouched).
- Registration no longer shows the generic "Failed to create user" when a
  phone number is already registered. Better Auth only pre-checks duplicate
  emails, so a duplicate phone that slipped past the pre-flight conflict
  check surfaced as that library message. Sign-up errors now go through one
  shared mapper (`mapSignUpErrorMessage` in `src/lib/auth/validation.ts`)
  that turns duplicate-phone, duplicate-email, and the generic failure into
  actionable "already registered" guidance, without exposing internal
  errors. Phone-first registration is unchanged: email stays optional, and a
  blank email still registers with the phone-derived identifier.
- Manual reseller wallet credits can no longer be applied twice by a retry.
  `addWalletBalanceAction` accepts an idempotency reference and skips the
  credit when the wallet already has a ledger entry with that reference
  (`src/lib/finance/manualCredit.ts`); both "Add balance" on
  `/admin/wallets` and the balance field in the reseller edit modal send
  one. If the reseller update fails after its balance increase was applied,
  the modal now says so, and saving again does not re-credit it. Uses the
  existing `WalletTransaction.reference` column — no schema change, and the
  append-only ledger is unchanged. Protection covers sequential retries;
  there is no database uniqueness constraint yet, so two truly simultaneous
  identical submissions are not blocked.
- Product detail buy box now shows a product's real database variants
  instead of a placeholder "Standard" option. `defaultContent.variants`
  (`src/data/productDetailContent.ts`) was a non-empty single "Standard"
  group, so `storefrontProductService`'s
  `extraContent.variants.length > 0 ? extraContent.variants : buildVariantGroups(dbVariants)`
  never reached `buildVariantGroups` for any product lacking an authored
  `productDetailContent` entry — hiding real size/colour options. Setting it
  to `[]` restores the DB-backed variant selector (each option carries its
  `ProductVariant.id`, so Add to Cart / checkout bind the exact variant).
  Products with genuinely no variants now correctly show no selector.
- Admin-created orders (`createAdminOrderAction`) no longer hardcode
  `unitCost` to `0` — cost is resolved from the catalog (`resellerPrice ??
  cost` for reseller-attributed orders, `basePrice || cost` otherwise), so
  profit/margin figures on admin-created orders are no longer inflated to
  the full selling price.
- Customer/reseller product availability channels are now genuinely
  independent: `storefrontProductService.getAllProducts`/`getProductBySlug`
  previously filtered on `isAvailableForCustomers` unconditionally, so a
  reseller-only product (`isAvailableForCustomers: false`,
  `isAvailableForResellers: true`) 404'd for resellers too, not just guests.
  The storefront (`/`, `/products`, `/products/[slug]`, `/cart`) now resolves
  the viewer's role server-side and switches which availability flag gates
  the query — customer-role viewers still see only `isAvailableForCustomers`
  products, reseller/admin viewers see only `isAvailableForResellers` ones.
- Fixed a `Reseller` record serialization bug introduced by the subscription
  fields below: `getCurrentResellerProfileAction`, `getResellerDashboardDataAction`,
  and `updateResellerProfileAction` all returned the raw Prisma record via
  `{ ...record }`, which broke the moment `Decimal` fields
  (`subscriptionFee`, `securityDepositOverride`) were added to the model —
  Next.js refuses to pass a `Decimal` instance from a Server Action to a
  Client Component. All three now explicitly convert the new fields to
  `Number`/ISO string, matching how every other money/date field in these
  DTOs is already handled.

### Added
- The Reseller Kit (`/products/[slug]`) moved from below the description
  tabs to directly above Buy Now/Add to Cart, inside the purchase panel, and
  now shows Reseller Purchase Price and Minimum Selling Price explicitly
  alongside the existing editable selling price and live profit — plus an
  inline warning when the entered price is below the MSP floor. Replaces the
  smaller `ResellerProfitCard` that previously sat in that spot (removed).
  Customer/guest pages are unaffected — the panel is still reseller/admin-only.
- Checkout (`/checkout`) Order Summary now has a per-item remove control.
  Removing an item updates the cart (and therefore subtotal/delivery/total)
  immediately via the existing `useCart().removeItem`; works identically for
  guest, logged-in customer, and reseller checkout since cart state is
  client-side regardless of auth. Not shown on the read-only order-success
  summary.
- Reseller onboarding finance tracking. `Reseller` gained subscription
  bookkeeping fields (plan, fee, payment status/date/method/reference — admin
  bookkeeping only, no billing automation) editable from the existing
  admin edit-reseller modal, plus `securityDepositOverride` for a
  per-reseller required-balance threshold. A new admin setting ("Default
  Reseller Security Deposit," `/admin/settings/resellers`, embedded on the
  main Settings page too) provides the fallback when no override is set —
  the resolved requirement and a Funded/Below Requirement status now show on
  the admin reseller profile. `/checkout/success` shows an additional
  "Reseller Order — Action Needed" message with the required deposit amount
  when the signed-in checkout session holds the RESELLER role; customer and
  guest checkout are unaffected. None of this touches the wallet ledger,
  settlement engine, `securityDepositPerOrder`, or payment/courier
  integrations — the deposit requirement is a read-only comparison against
  the existing wallet balance projection.
- Storefront checkout attributes orders to a reseller. The existing
  "Reseller Code (optional)" field at `/checkout` — previously collected but
  never sent — is now resolved server-side to a real `Reseller.id` via the
  existing `lookupResellerByCodeAction` (ACTIVE resellers only; an unknown or
  inactive code just doesn't attribute, it never blocks checkout). No schema
  change: `Order.resellerId` already existed. Deliberately does **not** route
  through `orderService.placeOrder`'s existing `resellerId` parameter, since
  that branch also holds a wallet security deposit against the order's
  buyer — correct for admin-attributed orders where the reseller places the
  order themself, wrong here where the buyer is an unrelated customer and
  the reseller is only earning a referral commission. Instead,
  `submitStorefrontOrderAction` sets `Order.resellerId` and recomputes
  `Order.resellerProfit` (using `resellerPrice ?? cost` as the basis, same
  formula `orderService.placeOrder` already uses) in a follow-up update once
  the order exists, leaving `Order.securityDeposit` at 0. The reseller
  dashboard's own order-creation flow (`createResellerOrderAction`) and
  admin manual orders are untouched.
- Admin financial reporting (`/admin/reports`, new "Reports" nav item): Sales
  Report (total sales, order count, customer vs. reseller split), Daily
  Report (day-by-day revenue/product cost/gross profit/delivery cost/
  discounts/net profit), and Business Report (total revenue, direct customer
  sales, reseller-attributed sales, reseller purchase value, reseller profit,
  platform profit, subscription income, deposits collected, withdrawals
  paid) — all date-range filtered (reusing the existing `DateRangePicker`)
  with an order-source filter (All/Customer/Reseller) on Sales and Daily.
  Every figure is computed server-side from `Order`/`OrderItem`'s own
  immutable snapshot fields, never the live product catalog, so a report for
  a past period stays accurate even after prices change.
- `Order` gained `platformCost`: Bitoron's own true cost basis
  (`variant.cost ?? product.cost`), snapshotted at order-creation time
  alongside the existing `resellerProfit`. This was required for "platform
  profit" to be reportable at all — `OrderItem.unitCost`/`unitProfit` hold
  the *reseller's* cost basis for attributed orders (not the platform's), so
  there was previously no stored value to compute the platform's own margin
  from on those orders. Snapshotted at all three order-creation call sites
  (`orderService.placeOrder`, covering storefront and admin orders;
  `createResellerOrderAction` for reseller-panel orders) independently of
  the `resellerId` branch, so it reflects the platform's true cost
  regardless of who bought. Pre-migration orders read `platformCost: 0`, the
  standard limitation of an additive, zero-backfill column.

### Fixed
- `computeRange()`'s default reference date (`src/lib/admin/dateRanges.ts`)
  was hardcoded to a fixed demo date (`2026-07-31`) rather than the actual
  current date. Every caller that didn't pass `now` explicitly — including
  the live `/admin` dashboard's "Today"/"Last 7 Days" presets via
  `DashboardMetrics.tsx` — was silently scoped to that fixed date instead of
  today, understating recent activity by however many days had passed since
  that date. Now defaults to `new Date()`; `DEMO_NOW` is kept exported for
  any test/fixture that wants a stable reference date.
- Reseller activation now provisions a wallet consistently. Two admin paths
  could flip `Reseller.status` to ACTIVE — the quick "Activate Account"
  action and the "Edit Details" form's Status dropdown — but only the first
  created a `Wallet`. A reseller activated via the edit form ended up ACTIVE
  with no wallet, breaking withdrawal requests and balance display until an
  unrelated action happened to trigger the existing lazy-provisioning
  backstop. Both paths now call a shared `ensureResellerWallet()` helper
  (idempotent — checks for an existing wallet by `resellerId` before
  creating one, never touches balances on an existing wallet).
- Reseller dashboard/profile/withdrawal actions now enforce
  `Reseller.status === "ACTIVE"` server-side, not just via UI. Previously,
  `getResellerDashboardDataAction`, `getCurrentResellerProfileAction`,
  `updateResellerProfileAction`, and `requestResellerWithdrawalAction` were
  gated only on holding the RESELLER role — a self-registered reseller was
  fully able to view the dashboard and edit their profile the instant they
  signed up, before any admin approval (withdrawal was accidentally safe
  only because a PENDING reseller has no wallet yet — a fragile invariant,
  not a real check). `createResellerOrderAction` already had the correct
  check; `updateResellerProfileAction` and `requestResellerWithdrawalAction`
  now match it. `Reseller.status` is the sole authoritative field for all of
  this — `verificationStatus` remains informational only, unchanged. The
  dashboard (`ResellerDashboardClient.tsx`) now shows a status banner
  ("Application Pending Review" / "Account Suspended" / "Application
  Rejected") and disables the New Customer Order / Request Payout buttons
  whenever `status !== "ACTIVE"`; this is a UX layer on top of the
  server-side checks above, not a substitute for them.

### Added
- Admin Media Gallery picker supports multi-select. `MediaLibrary` /
  `MediaLibraryModal` gained an opt-in `multiple` + `onSelectMultiple` mode
  (checkbox per asset, "Add Selected Images (N)" confirm button) alongside
  the existing single-click `onSelect` mode, which is unchanged and still
  used wherever `multiple` isn't passed. `ProductImageUploader`'s "Choose
  from Media Library" now uses the multi-select mode, so an admin can check
  several images and attach them to a product in one action instead of
  reopening the picker per image.
- One-time backfill (`scripts/backfill-product-image-media-assets.ts`,
  dry-run by default) linked 5 `ProductImage` rows that already held a
  Cloudinary URL directly in `url` — uploaded through the media manager
  before this link was correctly threaded through — to their matching
  `MediaAsset` row, by exact `url`/`publicUrl` match. Purely additive: no
  deletion, no re-upload, `url` itself untouched (it already rendered
  correctly via the legacy fallback); this only restores the intended
  `ProductImage.mediaAssetId` relation. Verified: all 5 rows now resolve
  `mediaAsset.publicUrl` correctly.

### Fixed
- `OrderStatus` had two out-of-sync definitions: the real Prisma enum (9
  values) and a hand-written domain type (`src/lib/database/enums.ts`,
  `ORDER_STATUSES`) that additionally listed `CONFIRMED`/`PACKED`, which
  don't exist in the schema. `OrderService.updateOrderStatus`'s
  `VALID_TRANSITIONS` state machine and `orderLifecycle.ts` both referenced
  these phantom values; a prior fix had patched the state machine's
  transition table but not the underlying type, so `tsc` still failed the
  `Record<OrderStatus, ...>` exhaustiveness check. `ORDER_STATUSES` now
  matches the Prisma enum exactly. Introduced a single shared
  `ORDER_STATUS_LABELS`/`humanizeOrderStatus()` (`src/lib/admin/orderLifecycle.ts`)
  mapping every real status to a business-friendly label (e.g.
  `HOLD_APPLIED` → "Approved", `RETURNED` → "Delivery Failed"), now used
  consistently in the admin orders table, order detail/edit modals, and the
  reseller dashboard's order table — previously each surface derived its own
  label independently. Updated the 3 stray `.test.ts` files and 1 mock-data
  row that referenced `"CONFIRMED"` to use real statuses.
- Wishlist button on `/products` (and everywhere `ProductCard` renders with
  `showWishlist`) didn't work — clicking it silently did nothing.
  `WishlistButton` was wrapped in an extra `<div className="pointer-events-auto relative z-10">`
  that had no content in normal document flow (its only child is
  `position: absolute`), so it collapsed to zero height immediately after
  the image and anchored the button's `absolute right-3 top-3` to that low
  position instead of the image's corner — landing the button below the
  image, where it was invisibly overlapped and click-intercepted by the
  card's content block. Fixed by rendering `WishlistButton` as a direct
  child of the image wrapper, matching the working `onRemove` button's
  pattern.
- Checkout success page's reseller banner reused generic wording ("please
  maintain your required security deposit balance"). Rewritten to the
  specific action-required copy: "Your order has been submitted
  successfully. To process and approve this order, please deposit the
  required security amount. After admin verification, the order status will
  be updated and you can track it from My Customer Orders." The deposit
  amount itself was already correctly resolver-driven
  (`resolveResellerSecurityDeposit`) — the "sometimes ৳350" report was the
  resolver working as designed (SystemSetting default had been changed to
  350, with one reseller on a ৳500 override), not a bug.

### Added
- Admin order list/detail/edit views now show reseller attribution and
  deposit status. `AdminOrder` gained `depositStatus: "PENDING" | "VERIFIED" | null`,
  computed in `getAdminOrdersAction` by comparing each attributing
  reseller's `WalletProjectionService` balance against their resolved
  required security deposit (batched per unique `resellerId`, not per
  order). `OrderDetailModal` and `OrderEditModal` show Customer info,
  "Submitted by" reseller name/code, and a Security Deposit badge; the edit
  modal's status dropdown is now generated from `ORDER_STATUS_LABELS`
  instead of a hardcoded list.
- Reseller dashboard "My Customer Orders" table gained Product (first
  item's name, or "`<name>` + N more" for multi-item orders) and Amount
  (`grandTotal`) columns, plus a Deposit column reflecting the reseller's
  own current deposit status — the same figure the checkout success page
  and admin views show, computed once via `resolveResellerSecurityDeposit`
  against the wallet projection.
- Real `BITORONCMSG` coupon (10% off, ৳200 max discount, no expiry) created
  via a new idempotent script (`scripts/create-bitoroncmsg-coupon.ts`) for
  the specific per-product decorative code shown on the "Men's Classic
  Suede Cork Sandals" product page. Product pages show a deterministic
  presentational-only coupon code per product (`BITORON` + first 4 chars of
  the product id, see `PurchasePanel.tsx`) that isn't backed by a real
  `Coupon` row by default; this creates the one row for the specific code
  that was reported broken, without changing that wider pattern. Verified
  live at checkout: applies, discount computes correctly (10% of subtotal,
  capped at ৳200), respects the real `resolveCoupon()` validation used by
  `CouponInput`.
- Reseller product page's Facebook Caption editor moved out of the Reseller
  Kit panel (where it crowded the pricing/profit calculator) to its own
  section after the Buy Now / Add to Cart / Wishlist row, directly above
  the Description tab. Caption state lifted from `ResellerKitPanel` to
  `PurchasePanel` (`ResellerKitPanel` now takes a plain `caption` string
  prop instead of owning its own copy) so the same live-edited caption
  feeds both the Reseller Kit's "Share to Sell" actions and the new caption
  editor.
- Homepage "Top Categories" now shows exactly one row at every breakpoint
  (3 categories + Show More on mobile, 5 + Show More on tablet, 6 + Show
  More on desktop) instead of the full category list wrapping across
  several rows. Implemented with per-item responsive `hidden`/breakpoint
  visibility classes (CSS grid auto-flow compacts around the hidden items)
  rather than slicing the array per breakpoint, so it stays SSR-safe with
  no layout shift. The always-visible "Show More" tile links to
  `/categories`.
- All 408 remaining local product images (`ProductImage` rows still
  pointing at `/products/*.svg`) migrated to Cloudinary via a new,
  idempotent, resumable script (`scripts/migrate-product-images-to-cloudinary.ts`,
  dry-run by default, `--apply` to write, `--limit=N` for smoke-testing).
  For each row: uploads the local file to Cloudinary (`bitoron/products`
  folder), creates a `MediaAsset` row, and updates
  `ProductImage.mediaAssetId`/`url` — `position` (gallery order/primary
  image) is never touched. Identical source paths referenced by more than
  one row are uploaded once per run and reused. Combined with the 5 rows a
  prior backfill had already linked, all 413 `ProductImage` rows now
  resolve through `MediaAsset`/Cloudinary; 0 failures, 0 missing files.
  Local files under `public/products/` are intentionally **not** deleted
  yet — see `docs/database/decisions.md` for the verification/cleanup plan.
  Added a companion read-only audit script,
  `scripts/audit-local-product-images.ts`.

### Added — Email Phase 1: SMTP foundation, password reset, verification
- New `src/lib/email/` module: `smtpClient.ts` (nodemailer, two independent
  sender identities — `noreply@bitoron.bd` system mail and
  `info@bitoron.bd` support mail, each with its own SMTP credentials read
  from env vars only, never hardcoded), `service.ts` (`sendEmail()` — the
  single seam everything should call; never throws, always logs the
  attempt), and `templates/` (shared branded layout +
  password-reset/email-verification templates, HTML-escaped user input).
- `EmailLog` model (`recipient`, `sender`, `template`, `subject`, `status`,
  `error`, `relatedType`/`relatedId`, `createdAt`) — an audit trail for
  every send attempt, success or failure. Not a foreign-key relation to any
  domain model, so logging a send never blocks on or cascades against the
  record it's about.
- Better Auth (`src/lib/auth/betterAuth.ts`) now has real
  `emailAndPassword.sendResetPassword` and
  `emailVerification.sendVerificationEmail` callbacks (`sendOnSignUp: true`
  so a verification email actually goes out at registration). Both skip
  silently for phone-only customers' synthetic sentinel email
  (`{phone}@phone.bitoron.bd`, see `isPhoneEmail()`) — there's nothing real
  to send to. `requireEmailVerification` is deliberately left `false`:
  Bitoron is phone-first and many customers never supply a real email, so
  verification stays informational, never a login gate.
- `src/lib/auth/betterAuthClient.ts`'s `requestPasswordReset`,
  `resetPassword`, and `verifyEmail` were hardcoded no-op stubs that always
  reported success without calling Better Auth at all — every auth email
  flow silently did nothing. Replaced with real calls to Better Auth's
  `requestPasswordReset`/`resetPassword`/`verifyEmail` client methods.
  `requestPasswordReset` always returns `{ ok: true }` regardless of the
  underlying result (matching Better Auth's own server-side behavior) to
  prevent account enumeration via response difference.
- Verified end-to-end against a live (deliberately unreachable) SMTP host:
  registration and password-reset requests both complete normally and
  return 200 even when the email send fails; the failure is logged to
  `EmailLog` with the transport error only (never the SMTP password);
  phone-only registration and a nonexistent-email reset request both
  correctly produce zero send attempts. Real Hostinger credentials are not
  yet configured — see `SMTP_SYSTEM_PASS`/`SMTP_SUPPORT_PASS` in `.env`.

Explicitly out of scope for this phase (tracked for later): order/reseller
lifecycle emails, SMS, any change to the existing in-app
`NotificationService`/`eventBus`.

### Added — Email Phase 1 cleanup
- `.env.example` is now tracked in git (previously excluded entirely by the
  blanket `.env*` gitignore rule, so the SMTP variable names added above
  existed only in the local, untracked `.env`). Every SMTP variable now has
  its own comment explaining what it's for; no secrets, placeholders only.
- Admin Settings (`/admin/settings`) gained an "Email (SMTP)" card
  (`TestEmailForm.tsx` + `sendTestEmailAction`) — a one-click SMTP
  connectivity check that sends a single test email via the `system`
  sender and reports success/failure, following the same
  fetch-action/embedded-`Card` pattern as the existing delivery-charges and
  reseller-deposit settings. Every attempt is still recorded in `EmailLog`
  (via `sendEmail()`) and separately audit-logged
  (`TEST_EMAIL_SENT`). No new `SystemSetting` — this is a stateless action,
  not a persisted setting.
- Verified SMTP variable naming is identical across `src/lib/email/smtpClient.ts`
  (the only file reading these env vars) and `.env.example` — 7 variables,
  no drift. `betterAuth.ts` never reads SMTP env vars directly; it only
  goes through `sendEmail()`.

### Added — Reseller profit settlement
- Resellers now actually get paid for delivered orders. `Order.resellerProfit`
  was computed and displayed everywhere but never converted into a real,
  withdrawable wallet balance — this closes that gap with a two-phase
  accrue-then-release model, not instant crediting: on a genuine transition
  into `DELIVERED` (never on a re-save of an already-delivered order), a new
  `reseller_profit` `WalletTransaction` is appended with `status: PENDING`,
  atomically with the order status write (same `prisma.$transaction` that
  already handles the security-deposit hold transition). PENDING profit
  counts toward `lifetimeEarnings` but never `availableBalance` — an admin
  releases it (`PENDING` → `COMPLETED`) once its clearance window has
  elapsed, via a new "Release Matured Profits" button on `/admin/wallets`
  (manual for MVP; the same `ResellerEarningsService.releaseMaturedProfit()`
  can be called from a scheduled job later with no logic change).
- Wallet owner is always resolved via `Order.resellerId` → `Reseller.userId`
  — **never** `Order.userId`. For storefront orders attributed via a
  referral code, `Order.userId` is the *customer's* own account, not the
  reseller's; using it would have credited the wrong wallet (or none at
  all). Verified live: a referral-attributed order credited the referring
  reseller's wallet, not the customer's.
- New `reseller_profit_clearance_days` `SystemSetting` (default 7,
  admin-editable at `/admin/settings` and `/admin/settings/resellers`,
  `ProfitClearanceForm.tsx`) — the same env-free, DB-backed pattern already
  used for the reseller deposit default.
- Double-crediting is prevented at three independent layers: (1) a
  structural guard — only `currentStatus !== "DELIVERED" && newStatus === "DELIVERED"`
  accrues, so re-saving an already-delivered order is a no-op; (2) a
  defensive existence check before inserting; (3) a new
  `@@unique([orderId, type])` constraint on `WalletTransaction` — verified
  by attempting a raw duplicate insert directly against the DB, which
  Postgres correctly rejected.
- `WalletProjectionService`'s `WalletProjection` gained `pendingProfit` and
  `lifetimeEarnings`, computed from the ledger alongside the existing
  balance fields — `pendingProfit` for `PENDING` `reseller_profit` entries
  (real, but never counted in `availableBalance`), `lifetimeEarnings` as a
  monotonically-increasing "total ever earned" figure unaffected by later
  withdrawals. `PrismaWalletRepository.appendLedgerEntry()` now accepts an
  optional external transaction client (mirroring its sibling
  `transitionLedgerHoldStatus`) so it can participate in the caller's own
  `prisma.$transaction` instead of always opening its own.
- Reseller dashboard gained "Pending Profit" and "Lifetime Earnings" cards,
  visually distinct (amber) from "Available Balance" specifically so
  pending profit is never mistaken for withdrawable balance. Admin
  `/admin/wallets` gained matching "Total Pending Profit" metrics and a
  "Pending Profit" column per wallet.
- Every release and reversal writes an `AuditLogService` entry
  (`RESELLER_PROFIT_RELEASED` / `RESELLER_PROFIT_REVERSED`). Reversal
  (`ResellerEarningsService.reverseAccruedProfit()`) exists as a
  ready-to-use capability but isn't wired to any order-status transition
  yet — the current `OrderStatus` state machine has no transition
  representing a *post-delivery* return (`DELIVERED`'s only next state is
  `CLOSED`); a `CANCELLED`/`RETURNED` order never accrues profit in the
  first place since those are only reachable *before* `DELIVERED`.
- Verified live end-to-end: a direct customer order (no `resellerId`)
  reaching `DELIVERED` created zero `reseller_profit` entries even though
  its `Order.resellerProfit` snapshot was non-zero (confirms the code
  gates on `resellerId` presence, not profit amount); a referral order
  correctly credited the referring reseller's wallet as `PENDING`; backdating
  that entry past the clearance window and clicking "Release Matured
  Profits" moved it to `COMPLETED` and increased available balance by
  exactly the released amount, visible immediately on `/admin/wallets`.
- Explicitly unchanged, as required: `reportActions.ts` (still reads
  `Order.resellerProfit` directly — a different, intentionally separate
  question from wallet balance), checkout/pricing, withdrawal
  request/approval logic, payment gateway.

## [0.1.0] — Homepage

### Added
- Next.js 15 App Router scaffold (TypeScript strict mode, Tailwind CSS 4,
  ESLint 9, Turbopack).
- Site chrome: `AnnouncementBar`, `SiteHeader` (`Logo`, `SearchBar`,
  `HeaderActions`), `NavBar` with `CategorySidebar`.
- Homepage sections: `Hero`, `FeatureStrip`, `TopCategories`,
  `TrendingProducts` (with `ProductCard`, wishlist toggle), `StatsBanner`,
  `HowItWorks`, `Testimonials`, `CtaBanner`, `TrustBadges`.
- Shared UI primitives: `Button`, `Container`, `IconCircle`,
  `SectionHeading`, `PlaceholderArt`, `RatingStars`.
- Static content/data layer (`src/data/home.ts`, `src/data/navigation.ts`)
  and shared types (`src/lib/types.ts`), currency formatting for BDT
  (`src/lib/format.ts`).
- Design tokens (brand orange primary, accent, success, ink text scale) and
  a custom `xs: 480px` breakpoint in `globals.css`.
- Accessibility baseline: skip-to-content link, `aria-pressed`/`aria-label`
  on icon controls, visible focus rings, `prefers-reduced-motion` support.
- GitHub → Hostinger Web Apps deployment via direct repository integration.

[Unreleased]: https://github.com/neotanvir/bitoron/compare/main...HEAD
[0.1.0]: https://github.com/neotanvir/bitoron/commits/main
