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

### Changed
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
