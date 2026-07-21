# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/), and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Project documentation: `roadmap.md`, `architecture.md`, `database.md`,
  `api.md`, `ui-guidelines.md`, this changelog, and `CLAUDE.md`.
- Product Listing page (`/products`): sidebar filters (category, brand, price,
  availability, rating), sort, grid/list toggle, static pagination, reusable
  `Breadcrumb`, `EmptyState`, and `Skeleton` primitives.
- Product Details page (`/products/[slug]`): image gallery with thumbnails,
  meta, pricing, the Bitoron reseller profit card, quantity selector, Buy Now
  / Add to Cart, reused wishlist, description, specifications, and related
  products — all on static mock data. Business logic in `lib/productDetail.ts`.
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

### Changed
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
