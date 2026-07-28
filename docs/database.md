# Database Design (Prospective)

**Status: design only — nothing in this document is implemented.** No schema,
migration, or ORM has been added to the codebase yet (Phase 3). This is a
proposal to align on before implementation starts, and to unblock designing
auth and checkout ahead of time.

## Recommended ORM

**Prisma**, against PostgreSQL. Rationale: first-class TypeScript client
generation matches the existing strict-TypeScript codebase, migration
history is file-based (easy to review in PRs), and it plays well with
Next.js route handlers and Server Actions.

## Entities and relationships (ERD-style)

```
users ──< addresses
users ──< resellers (1:1, optional — a user becomes a verified reseller)
users ──< reviews
users ──< notifications
users ──< carts (1:1 active cart per user, optional for guest carts)
users ──< orders (as customer)
resellers ──< orders (as the reseller who placed/sold it)
resellers ──< wallet & ledger entries (security deposit holds, deposit refunds, delivery cost deductions)

roles ──< users (many-to-many via a join table, or single role_id per user)

brands ──< products
categories ──< categories (self-referencing, for subcategories)
categories ──< products (many-to-many via a join table, or single category_id)
products ──< product_images
products ──< inventory (1:1 or 1:many if tracking per-warehouse stock)
products ──< reviews
products ──< coupons (many-to-many, for product-scoped coupons)

carts ──< cart_items >── products
orders ──< order_items >── products
orders ──< payments (1:many — supports partial/multiple payment attempts)
orders ──< addresses (shipping + billing reference)
orders ──< coupons (nullable FK — coupon applied at checkout)

banners — standalone, no FK (admin-managed homepage/campaign content)
settings — standalone key/value table (site-wide config, no FK)
```

## Table notes

### users
Core identity table for anyone who can log in (customer, reseller, admin).
`role` is resolved via `roles` (see below) rather than a boolean flag, so
permissions can grow past customer/reseller/admin without a migration.

### roles
Lookup table (`customer`, `reseller`, `admin`, and any future role). Keeping
this as a table rather than an enum lets role permissions be extended without
a schema change — important given Phase 4 adds reseller-specific access and
Phase 3 adds an admin dashboard.

### resellers
Extends `users` 1:1 for accounts that operate as resellers — commission
rate, wallet balance, payout details. Kept separate from `users` so the
customer-facing schema doesn't carry reseller-only columns for every user.

### products / categories / brands / product_images / inventory
Standard catalog shape. `product_images` is a separate table (not a column on
`products`) to support multiple images per product, matching the current UI
(`PlaceholderArt` stands in for a future image gallery). `inventory` is
separate from `products` so stock can later be tracked per warehouse/location
without reshaping the product table.

### carts / orders / order_items
`carts` holds the current, mutable pre-checkout state; `orders` +
`order_items` are the immutable record created at checkout. This split
avoids ever mutating a placed order's line items after the fact.

### payments
Separate from `orders` to support multiple payment attempts/methods per
order (e.g. a failed attempt followed by a successful one, or partial COD +
online payment), and to keep gateway-specific fields out of the `orders`
table.

### addresses
Shared table for both user-saved addresses and the shipping/billing address
captured at order time (orders reference an address row rather than
duplicating address fields inline).

### coupons
Referenced by `orders` (which coupon was applied) and optionally scoped to
specific `products` via a join table. Fields: code, discount type
(percentage/fixed), value, usage limit, expiry, and active flag.

### reviews
Belongs to both a `product` and a `user` (the reviewer); includes rating and
text, matching the `RatingStars` UI already in use.

### notifications
Per-user notification log (order status changes, commission payouts,
promotions) — feeds the Phase 5 "Notification System."

### banners
Admin-managed promotional banners (homepage hero, campaign strips) — no
foreign keys, just content + scheduling fields (active from/to, target link).

### settings
Generic key/value store for site-wide configuration (e.g. default commission
rate, delivery charge, maintenance mode) so operational values don't require
a code deploy to change.

## Open questions before implementation

See also the "Open decisions" list in this task's final summary and in
`CLAUDE.md` — the main ones affecting this schema:

1. Are categories single-parent (one `category_id` per product) or
   many-to-many? Affects whether a join table is needed from day one.
2. Does a user need multiple roles simultaneously (e.g. reseller *and*
   admin), or is one role per user sufficient? Affects whether `roles` is a
   join table or a single FK on `users`.
3. Is reseller commission calculated per-order (stored on `order_items`) or
   derived from `resellers` + `products` rates at read time? Affects whether
   a dedicated `commission_ledger` table is needed in Phase 4.
4. Multi-currency: the storefront currently only formats BDT (`formatTaka`)
   — confirm no other currency support is needed, since that would affect
   `products.price` and `payments` precision/columns.
