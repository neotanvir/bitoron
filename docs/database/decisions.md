# Architectural Decisions

Every decision taken while designing the database foundation, with rationale.

## 1. TypeScript models are the source of truth (authored before Prisma)

Per the milestone, the domain was modeled as plain TypeScript interfaces
(`src/lib/database/`) first, then mirrored into `prisma/schema.prisma`. This
keeps the domain independent of the ORM: the app already compiles against these
types with no `@prisma/client` present, and a future Prisma introduction only
has to reconcile generated types against them.

## 2. PostgreSQL as the target database

Chosen for relational integrity (foreign keys, transactions), rich types
(`Decimal`, `Json`, enums), and mature Prisma support. Reflected in the
`datasource db { provider = "postgresql" }` block. `DATABASE_URL` is left unset
because nothing connects yet.

## 3. Money as `Decimal(12,2)` in the DB, `number` in TypeScript

Money is `Decimal(12, 2)` in Prisma to avoid binary floating-point rounding on
currency. In the TypeScript DTOs it is the `Money` alias (`= number`), since
values crossing the wire/UI are plain numbers; the precision guarantee lives at
the persistence boundary. `12,2` supports amounts up to 9,999,999,999.99 BDT.

## 4. cuid string IDs

All primary keys are `String @id @default(cuid())`. cuids are collision-safe,
URL-safe, non-sequential (no enumeration leakage), and generated app-side.
Represented as the `ID` (`= string`) alias in TypeScript.

## 5. Timestamps everywhere; immutable rows omit `updatedAt`

Most entities carry `createdAt` + `updatedAt` (the `Timestamps` interface /
`@default(now())` + `@updatedAt`). Append-only rows — `WalletTransaction`,
`Wishlist`, `Notification`, and the join tables — intentionally have only
`createdAt`, because they are never mutated in place.

## 6. Full RBAC via join tables (User ↔ Role ↔ Permission)

Roles and permissions are separate entities linked many-to-many through
`UserRole` and `RolePermission`. This lets permissions grow without schema
changes and supports a user holding multiple roles (e.g. reseller **and**
admin) — an open question flagged in the earlier `docs/database.md` is resolved
here in favour of many-to-many.

## 7. Single primary category per product + a category tree

`Product.categoryId` is a required FK to one `Category`, and `Category` is a
self-referencing tree (`parentId`). This matches the storefront, which uses one
`categorySlug` per product. Multi-category tagging (a `ProductCategory` join) is
deliberately deferred; it can be added without touching existing columns.

## 8. Variants own stock; `Product` holds defaults

Every purchasable unit is a `ProductVariant` (unique `sku`), and `Inventory` is
1:1 with a variant. `Product.price`/`cost` are defaults that a variant may
override (`ProductVariant.price` nullable = inherit). Products with no real
options still have exactly one variant. This normalizes pricing and stock and
avoids sparse per-product stock columns. `ProductImage` is a separate table to
allow multiple ordered images.

## 9. Three pricing tiers; reseller profit is derived from `price − resellerPrice` and snapshotted on orders

`Product` carries three independent price points: `cost` (Bitoron's own
internal/supplier cost — unaffected by this section), `resellerPrice` (what
Bitoron charges a reseller for the item — nullable, falls back to `cost` for
products created before this field existed) and `price` (the customer selling
price). `minSellingPrice` is the floor a reseller's own selling price must
clear. `ProductVariant.resellerPrice` follows the same nullable-override
pattern as `ProductVariant.price`/`cost`.

A reseller's margin is `sellingPrice − resellerCost`, where `resellerCost =
variant.resellerPrice ?? product.resellerPrice ?? product.cost`. It is
resolved server-side at order-creation time — never trusted from the client —
and **snapshotted** on `OrderItem` (`unitPrice`, `unitCost`, `resellerProfit`,
`productName`, `sku`) so a placed order is immutable even if the catalog
changes later. `Order` stores its money totals for the same reason.

`Product.isAvailableForCustomers` / `isAvailableForResellers` (both default
`true`) gate whether a product is shown/purchasable on the storefront vs. the
reseller panel, independently of `status`.

## 10. Carts reference variants; orders snapshot them

`CartItem` references a live `productId`/`variantId` + quantity (price resolved
at read time), because a cart is mutable and should reflect current prices.
`OrderItem` copies the values at purchase time. A `Cart` belongs to a `userId`
**or** a guest `sessionId` (both nullable) to support guest carts.

## 11. Payments are a child collection of Order

One `Order` has many `Payment` rows so multiple attempts / partial or mixed
payments (a failed try then a success, or COD + online) are representable
without overloading the order. Gateway specifics live in `Payment.gatewayResponse`
(`Json`), keeping provider fields out of `Order`.

## 12. Wallet balances are backed by an append-only ledger

`Wallet` holds cached `balance` / `pendingBalance`, but the source of truth is
`WalletTransaction` (CREDIT/DEBIT with `balanceAfter`). A wallet without a
ledger is not auditable, so the ledger is included even though it was not in the
original entity list. `Commission` accrues per order; `Withdrawal` draws the
wallet down. `referenceId` links a transaction back to its order/withdrawal.

## 13. Coupons store aggregate usage; per-user redemption deferred

`Coupon` carries `usageLimit`/`usageCount` and `perUserLimit`. Enforcing the
per-user cap needs a `CouponRedemption` table (userId, couponId, orderId); it is
noted as a near-term extension rather than built now, to keep the first cut
focused. `Coupon.value` is percentage (0–100) or a fixed amount depending on
`type`.

## 14. Wishlist modeled as a per-user/per-product row

`Wishlist` is a single row per (userId, productId) with a unique constraint,
not a container + items, because the storefront only needs one default
wishlist. A named/multiple-wishlist model can replace it later.

## 15. Enums as const-tuple + union in TS, native `enum` in Prisma

Each enum is a `readonly` tuple plus a derived string-literal union
(`(typeof X)[number]`). This gives runtime-usable values (validation, selects)
and an exact type, with values matching the Prisma `enum` one-for-one.

## 16. Referential actions

`onDelete: Cascade` for owned children (a user's addresses, an order's items, a
variant's inventory). `onDelete: SetNull` for optional references that should
survive the parent (an order keeps its `resellerId`/`couponId`/`billingAddressId`
if that record is removed). Orders themselves are never cascade-deleted from a
user in practice; the relation is kept restrictive by default.

## 17. Indexing

Unique constraints on natural keys (`email`, `slug`, `sku`, `code`,
`orderNumber`, `Reseller.userId`, `Wallet.resellerId`). Secondary `@@index` on
common filter/foreign-key columns (status fields, `categoryId`, `userId`,
`resellerId`, `Notification(userId, readAt)`). Composite uniqueness prevents
duplicates (`CartItem(cartId, productId, variantId)`, `Review(productId, userId)`,
`Wishlist(userId, productId)`).

## 18. Repository interfaces, not implementations

`src/lib/repositories/` exposes only interfaces: a generic `Repository<T>`
(findById/findMany/create/update/delete with `Pagination`/`PaginatedResult`) plus
per-aggregate contracts with domain finders (e.g. `ProductRepository.query`,
`WalletRepository.recordTransaction`). Services will depend on these
abstractions so a Prisma-backed implementation — or an in-memory mock for tests
— can be provided later without changing business logic. `CreateInput<T>` /
`UpdateInput<T>` derive input shapes by omitting managed fields
(`id`, `createdAt`, `updatedAt`).

## 19. Reseller subscription is bookkeeping metadata; the security deposit
requirement is a separate concept from the per-order wallet hold

`Reseller` gained six `subscription*` fields (plan, fee, payment status/date/
method/reference) that the admin fills in manually when reviewing an
application — there is no billing integration, nothing computes or charges
these automatically. `Reseller.securityDepositOverride` (nullable) is a
**required-balance threshold** for account good-standing, resolved as
`securityDepositOverride ?? SystemSetting["reseller_default_security_deposit"]`
(`src/lib/reseller/depositSettings.ts`). This is intentionally distinct from
`FinanceSettings.securityDepositPerOrder` (`src/lib/finance/config.ts`), which
is the flat amount `WalletService.processOrderPlacement` holds per order —
that in-memory setting and the wallet ledger it feeds were left untouched.
The new threshold is read-only everywhere it's used (checkout success
messaging, admin profile display): it's compared against
`WalletProjectionService.getProjectedBalance().totalBalance`, never written
into a `WalletTransaction`.

All six subscription fields and `securityDepositOverride` are `Decimal`/plain
columns added to an existing model with no default that would change existing
rows' behavior — but any server action returning a `Reseller` record must
explicitly convert the `Decimal` fields to `Number` (and `DateTime` to ISO
string) before crossing the Server Action boundary to a Client Component;
spreading the raw Prisma record (`{ ...record }`), a pattern already used
elsewhere in this codebase, throws a "Decimal objects are not supported"
RSC error the moment a `Decimal` field is added to a model whose records get
spread that way. `getCurrentResellerProfileAction`, `getResellerDashboardDataAction`,
and `updateResellerProfileAction` were fixed for this when the fields were added.

## 20. Storefront reseller-code attribution reuses `Order.resellerId`; it does
not reuse `orderService.placeOrder`'s existing `resellerId` side effects

`Order.resellerId` and the reseller lookup fields (`Reseller.referralCode` /
`.referralNumber` / `.storeSlug`) already existed and needed no schema
change. The only gap was that `submitStorefrontOrderAction` never resolved
or stored a reseller code typed at checkout. The fix resolves the code via
the existing `lookupResellerByCodeAction` (ACTIVE resellers only) and writes
`Order.resellerId` — but as a follow-up `prisma.order.update()` after
`orderService.placeOrder` returns, rather than by passing `resellerId` into
that call.

The reason: `orderService.placeOrder`'s `resellerId` parameter (added for
`createAdminOrderAction`) conflates two unrelated things behind one `if
(resellerId)` check — (a) pricing the order's profit against
`resellerPrice` instead of platform cost, which storefront attribution
wants, and (b) calling `WalletService.processOrderPlacement(userId, ...)`
to hold a security deposit, which storefront attribution does not want,
because `userId` there is the *order's buyer* (the customer), not the
referring reseller. Customers never have a wallet, so that call would throw
"Insufficient available balance (BDT 0)" and hard-fail every attributed
checkout. (This same mismatch already exists latently in
`createAdminOrderAction` whenever an admin both selects a reseller and a
customer buyer with no/low wallet balance — noted here but intentionally
left unfixed, out of scope for the attribution task that surfaced it.)

Storefront attribution therefore only takes the part it needs: it recomputes
`resellerProfit` itself (`unitPrice − (variant.resellerPrice ?? product.resellerPrice
?? product.cost)`, the same formula `orderService.placeOrder` uses) and
writes `resellerId` + `resellerProfit` directly, leaving `securityDeposit`
at `0`. `orderService.placeOrder`, the reseller dashboard's own
`createResellerOrderAction`, and admin manual orders are all unchanged.
