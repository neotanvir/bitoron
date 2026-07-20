# Database Foundation

Prisma-ready data architecture for Bitoron. **Nothing here is connected to a
live database yet** — no client is generated and no migrations have been run.
This milestone defines the domain model, a Prisma schema draft, and repository
abstractions so services can be built against stable contracts before a
database exists.

## Layers

```
src/lib/database/     Persistence-agnostic TypeScript domain models (source of truth)
  common.ts           ID, Money, Timestamps, JsonObject
  enums.ts            All enumerations (const tuple + union type)
  models/             Entity interfaces grouped by area
prisma/schema.prisma  Prisma draft that mirrors the TS models (Postgres target)
src/lib/repositories/ Repository INTERFACES only — no implementations
docs/database/        This documentation (overview, decisions, ERD)
```

## Flow of truth

The TypeScript models in `src/lib/database/` are authored **first** and are the
canonical definition. `prisma/schema.prisma` is kept in sync with them by hand
for now; once Prisma is introduced, the generated `@prisma/client` types will
be reconciled against these models (see `decisions.md` for the mapping rules).
Services depend on the repository **interfaces**, never on Prisma directly.

## Entities

Core (the 22 requested): User, Role, Permission, Product, Category, Brand,
ProductVariant, Inventory, Cart, CartItem, Order, OrderItem, Payment, Address,
Coupon, Review, Wishlist, Reseller, Commission, Wallet, Withdrawal,
Notification.

Supporting entities added for a normalized, production-ready model (see
`decisions.md` for why): UserRole, RolePermission, ProductImage,
WalletTransaction.

## What is intentionally NOT here

- No `@prisma/client` dependency, no generated client, no `DATABASE_URL`.
- No migrations (`prisma migrate` has not been run).
- No repository implementations — abstractions only.
- No changes to any existing UI, cart, checkout, or auth code.

See [`decisions.md`](./decisions.md) for the architectural decision record and
[`erd.md`](./erd.md) for relationships.
