# Roadmap

## Vision

Bitoron.bd is a zero-investment reselling platform for Bangladesh: resellers
browse a shared product catalog, share products with their own customers at a
markup, and Bitoron handles sourcing, packing, and delivery. The platform
should feel as fast and trustworthy as a mainstream ecommerce storefront while
layering in reseller-specific tools (profit tracking, commission, wallet,
withdrawals) on top.

## Goals

- Ship a fast, accessible, mobile-first storefront before adding backend complexity.
- Keep the reseller and end-customer experiences distinct but sharing the same
  design system and component library.
- Introduce a real database and auth only once the storefront UX is validated,
  to avoid backend rework driven by late UI changes.
- Build features in vertical phases (below) rather than horizontally across
  the whole app, so each phase ships something demoable.

## Development Phases

### Phase 1 — Storefront UI
- Homepage
- Product Listing
- Product Details
- Categories
- Search
- Footer
- Mobile Navigation

### Phase 2 — Customer Accounts & Commerce
- Authentication
- Customer Dashboard
- Cart
- Checkout
- Orders
- Wishlist

### Phase 3 — Data Layer & Admin
- Database
- Prisma
- Products
- Categories
- Inventory
- Admin Dashboard

### Phase 4 — Reseller Platform
- Reseller Dashboard
- Commission
- Wallet
- Withdraw
- Analytics

### Phase 5 — Operations & Hardening
- Payment Gateway
- Courier Integration
- Notification System
- SEO
- Performance
- Security
- Reporting

## Sequencing notes

Phase 1 is UI-only and uses static data (see `src/data/`), matching the
current state of the codebase. Phase 3 (database) is a prerequisite for
Phase 2's persistence needs (accounts, cart, orders) even though Phase 2 is
listed first — in practice, Phase 2 and Phase 3 should be planned together
before either is implemented. See `database.md` for the schema this implies
and the open decisions that should be resolved first.
