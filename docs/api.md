# API Design (Prospective)

**Status: design only — no route handlers exist yet.** This documents the
intended REST surface for Phase 2/3, as Next.js route handlers under
`src/app/api/**/route.ts` unless noted as a Server Action.

Conventions:
- Base path `/api`, JSON request/response bodies.
- Auth-gated routes require a session; role-gated routes are marked accordingly.
- List endpoints support `?page=` / `?limit=` pagination (exact scheme TBD).

## Catalog

| Method | Route | Description | Auth |
|---|---|---|---|
| GET | `/api/products` | List/search/filter products | Public |
| GET | `/api/products/:slug` | Product detail by slug | Public |
| GET | `/api/categories` | List categories (tree or flat) | Public |
| GET | `/api/categories/:slug` | Category detail + its products | Public |
| GET | `/api/brands` | List brands | Public |

## Search

| Method | Route | Description | Auth |
|---|---|---|---|
| GET | `/api/search?q=` | Full-text product search | Public |

## Auth

| Method | Route | Description | Auth |
|---|---|---|---|
| POST | `/api/login` | Authenticate, start session | Public |
| POST | `/api/register` | Create account (customer or reseller) | Public |
| POST | `/api/logout` | End session | Session |
| POST | `/api/password/forgot` | Request reset link | Public |
| POST | `/api/password/reset` | Complete reset | Public |

## Cart

| Method | Route | Description | Auth |
|---|---|---|---|
| GET | `/api/cart` | Get current cart | Session or guest cart id |
| POST | `/api/cart` | Add item to cart | Session or guest cart id |
| PATCH | `/api/cart/:itemId` | Update line item quantity | Session or guest cart id |
| DELETE | `/api/cart/:itemId` | Remove line item | Session or guest cart id |

## Checkout & Orders

| Method | Route | Description | Auth |
|---|---|---|---|
| POST | `/api/checkout` | Create order from cart, initiate payment | Session |
| GET | `/api/orders` | List current user's orders | Session |
| GET | `/api/orders/:id` | Order detail | Session (owner or admin) |
| POST | `/api/orders/:id/cancel` | Cancel a pending order | Session (owner or admin) |

## Wishlist

| Method | Route | Description | Auth |
|---|---|---|---|
| GET | `/api/wishlist` | List wishlisted products | Session |
| POST | `/api/wishlist/:productId` | Add to wishlist | Session |
| DELETE | `/api/wishlist/:productId` | Remove from wishlist | Session |

## Reviews

| Method | Route | Description | Auth |
|---|---|---|---|
| GET | `/api/products/:slug/reviews` | List reviews for a product | Public |
| POST | `/api/products/:slug/reviews` | Submit a review | Session |

## Reseller

| Method | Route | Description | Auth |
|---|---|---|---|
| GET | `/api/reseller/dashboard` | Summary stats (sales, commission, wallet) | Reseller |
| GET | `/api/reseller/orders` | Orders sold by this reseller | Reseller |
| GET | `/api/reseller/wallet` | Wallet balance + ledger | Reseller |
| POST | `/api/reseller/withdraw` | Request a withdrawal | Reseller |

## Admin

| Method | Route | Description | Auth |
|---|---|---|---|
| GET/POST | `/api/admin/products` | List/create products | Admin |
| PATCH/DELETE | `/api/admin/products/:id` | Update/delete a product | Admin |
| GET/POST | `/api/admin/categories` | Manage categories | Admin |
| GET/POST | `/api/admin/coupons` | Manage coupons | Admin |
| GET/POST | `/api/admin/banners` | Manage homepage banners | Admin |
| GET | `/api/admin/orders` | All orders across the platform | Admin |

## Notifications

| Method | Route | Description | Auth |
|---|---|---|---|
| GET | `/api/notifications` | List current user's notifications | Session |
| POST | `/api/notifications/:id/read` | Mark as read | Session |

## Notes

- Payment-gateway callback/webhook endpoints (e.g. `/api/payments/webhook`)
  are intentionally left out of this list until a specific gateway is chosen
  (Phase 5) — each gateway has its own callback contract.
- Form-style mutations that don't need to be called from a client fetch
  (e.g. a checkout button that submits and redirects) may be implemented as
  Server Actions instead of a route handler where that's simpler; this table
  represents the REST surface for cases that do need one (client-side cart,
  reseller dashboard widgets, etc).
