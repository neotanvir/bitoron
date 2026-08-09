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

## 21. `Order.platformCost` snapshots the platform's own cost, separately
from `OrderItem.unitCost` (which holds the reseller's cost for attributed orders)

Financial reports need "platform profit" as its own line, distinct from
"reseller profit." That turned out to be unbuildable from existing columns:
`OrderItem.unitCost`/`unitProfit` (and `Order.resellerProfit`) are computed
against *whichever* cost basis was relevant to the order — the platform's
own `cost` for a direct order, but the reseller's `resellerPrice` for an
attributed one (§9) — so for an attributed order there was no stored value
representing what the platform itself paid. `Order.platformCost` (`Decimal(12,2)`,
default `0`) closes that gap: `variant.cost ?? product.cost`, summed across
items and snapshotted at order-creation time, computed the same way
regardless of `resellerId` — unlike `unitCost`, it never switches basis.
Platform profit is then `(subtotal − platformCost) − resellerProfit`.

One subtlety this surfaced: `Order.resellerProfit` is populated for *every*
order, not just attributed ones — for a direct order it holds
`unitPrice − platformCost` (the platform's full margin, computed via
`orderService.placeOrder`'s non-`resellerId` branch), not a reseller's cut,
since there's no reseller on that order. Reports that want "what resellers
actually earned" must scope the `resellerProfit` sum to `resellerId: { not:
null }` — summing it across *all* orders silently inflates reseller profit
(and correspondingly deflates platform profit) by every direct order's own
margin. `src/app/actions/admin/reportActions.ts`'s Business Report does this
scoping; it's the reason `resellerPurchaseValue` there is derived as
`resellerAttributedSales − resellerAttributedProfit` rather than from
`OrderItem.unitCost` directly — cheaper (no `OrderItem` join, just the two
`Order`-level fields already being summed) and immune to the same trap.

Snapshotted at the same three order-creation sites as `resellerProfit`:
`orderService.placeOrder` (storefront + admin orders) and
`createResellerOrderAction` (reseller-panel orders). Additive/zero-backfill
— pre-migration orders read `platformCost: 0`, so platform-profit figures
for historical date ranges undercount the platform-cost side until new
orders accumulate; this is flagged, not worked around, since backfilling it
accurately from current catalog prices would misrepresent what the order
actually cost at the time.

## 22. Reports read only Order/OrderItem's own immutable fields, aggregated
server-side per request — never the live catalog, never client-side fetch-all

Each of the three admin reports (`getSalesReportAction`, `getDailyReportAction`,
`getBusinessReportAction`) issues its own `prisma.order.aggregate`/`groupBy`-style
query scoped to `createdAt` between the requested range, rather than
following the existing `/admin` dashboard's pattern of fetching every order
and filtering client-side (`DashboardMetrics.tsx` via `getAdminOrdersAction()`,
unpaginated) — that pattern is fine at today's data volume but doesn't scale
as the reporting surface grows. The Daily Report still buckets by day in
JS rather than a raw-SQL date-trunc, to avoid a Postgres-specific query and
keep the whole read path in typed Prisma calls; each row is built from a
narrow `select` (five scalar fields), not full order/relation includes.

Day-bucketing uses the order's `createdAt` UTC date (`toISOString().slice(0,10)`),
while the `DateRangePicker`'s "Today"/"Yesterday" presets compute boundaries
in whatever timezone `new Date()` resolves to in the browser rendering them.
When that's not UTC, an order placed near local midnight can be *bucketed*
under the adjacent UTC calendar day in the Daily Report table, even though
it's correctly *included* in the selected range (the range boundaries
themselves are unaffected — only the row label a given order lands under
can shift by one day). Flagged as a known limitation rather than fixed here,
since resolving it means picking one canonical reporting timezone (likely
BDT/UTC+6, the business's own timezone) and applying it consistently on
both sides — a decision for whoever owns that call, not implied by anything
asked of this task.

`computeRange()`'s default `now` parameter was hardcoded to a fixed demo
date (`DEMO_NOW`, 2026-07-31) rather than `new Date()` — every caller that
didn't pass `now` explicitly, including the *live* `/admin` dashboard's
date-range presets, was silently scoped to that fixed date. Fixed to default
to `new Date()`; `DEMO_NOW` stays exported for tests/fixtures that want a
stable reference date.

## 23. Reseller activation, dashboard/profile/withdrawal gating, and admin
role-mutation audit — findings and what was (and wasn't) changed

A security/lifecycle audit covering admin privilege escalation, reseller
activation, and media storage was run before any code changed (see the
audit report in conversation history for full detail). Recorded here is
what the audit concluded and, separately, what got implemented from it —
the two aren't the same set, since some findings had no code to fix.

**Admin privilege escalation**: no live path was found anywhere in the
codebase that lets an ADMIN (or anyone) grant ADMIN/SUPER_ADMIN to an
account — `/admin/customers` has no role-editing UI, no server action
mutates a user's role to ADMIN, and Better Auth has no `admin()` plugin
configured. `AuthService.registerUser`'s `role?: "ADMIN"` parameter is
unreachable with that value from any real caller and, even if it were,
never writes a `UserRole` row in the live-DB path — it only tags an
in-memory DTO. `src/lib/admin/rbac.ts` already has a `ROLE_RANK`/`hasAtLeast`
hierarchy primitive, explicitly built for "future RBAC" but unused —
nothing today distinguishes "who can grant what," because there's no
role-mutation feature for that distinction to apply to. Not fixed, because
there was nothing to fix; flagged as the thing to reach for if a
role-management feature is ever built, rather than gating it the same way
as everything else (`requireRole(["ADMIN","SUPER_ADMIN"])`, which treats
the two identically).

**Reseller activation / dashboard gating** (implemented — see the
`ensureResellerWallet` helper in `resellerAdminActions.ts` and the status
checks in `profileActions.ts`/`orderActions.ts`/`ResellerDashboardClient.tsx`):
`Reseller.status` was confirmed as the sole field anything meaningful reads
— `verificationStatus` is written once at creation (`"APPROVED"` for
admin-created resellers, `"PENDING"` forever for self-registered ones,
since no UI ever exposes it for editing afterward) and read nowhere. Two
concrete gaps were fixed: (1) `updateAdminResellerAction` could flip status
to ACTIVE without provisioning a wallet, unlike `toggleResellerStatusAction`
— both now call a shared, idempotent `ensureResellerWallet(tx, reseller)`;
(2) dashboard/profile-read actions were role-gated only, so a PENDING
reseller (RESELLER role granted at self-signup, before any admin review)
could already view the full dashboard and edit their own profile —
`updateResellerProfileAction` and `requestResellerWithdrawalAction` now
reject non-ACTIVE resellers explicitly, matching the check
`createResellerOrderAction` already had. Read-only dashboard/profile
fetches (`getResellerDashboardDataAction`, `getCurrentResellerProfileAction`)
remain ungated deliberately — a PENDING/SUSPENDED/REJECTED reseller must
still be able to load the dashboard to see *why* selling features are
disabled, per the explicit requirement that PENDING resellers "can login."

**Media**: the live catalog's 408 local `/products/*.svg` images are
deliberate, git-committed placeholder art (`scripts/generate-demo-images.mjs`
generates them; `scripts/migrate-catalog-data.ts` seeds them), not orphaned
uploads — they cost nothing extra to host and were left untouched, pending
real product photography per product rather than a bulk migration to
Cloudinary that would just re-host placeholder shapes. The only genuine
gap found — 5 `ProductImage` rows holding a Cloudinary URL directly in
`url` with `mediaAssetId: null` — was backfilled (see the changelog entry);
the upload code path itself (`ProductImageUploader.tsx` →
`uploadMediaFileAction` → `catalogActions.ts`) was confirmed to already
thread `mediaAssetId` correctly for new uploads, so this was a one-time
data gap, not a recurring bug.

## 24. All 408 remaining local product images migrated to Cloudinary,
superseding §23's "leave it" call; local files kept, with a documented
cleanup plan and one landmine flagged for whoever eventually deletes them

§23 deliberately left the 408 local `/products/*.svg` placeholder images
untouched, reasoning they cost nothing extra to host and a bulk migration
would just re-host placeholder shapes. That call is superseded here: the
explicit task this time was "move all product images off local storage
(Hostinger) to Cloudinary," so the migration was executed regardless of
the placeholder-vs-real-photo distinction — Hostinger storage consumption
was the actual constraint driving the ask, not image quality.

Migration itself (`scripts/migrate-product-images-to-cloudinary.ts`, see
the changelog entry) is a plain data move — each `ProductImage.url` now
points at Cloudinary, `mediaAssetId` is set, `position` untouched. Nothing
architecturally new: it reuses the exact upload/MediaAsset shape
`uploadMedia()` (`src/lib/media/service.ts`) already produces for
real uploads, just invoked from a standalone script rather than a Server
Action — necessarily reimplemented inline (not imported) because that
module chain is `import "server-only"`-guarded, which hard-throws under
plain `tsx`/Node execution outside the Next.js webpack build.

**Local files were deliberately not deleted, for two reasons:**
1. Verification window — the task explicitly asked for local files to stay
   until the migration is confirmed correct in production, not just
   locally.
2. `scripts/migrate-catalog-data.ts` (the one-time script that originally
   populated these `ProductImage` rows) still calls
   `imagePathsFor()`/`primaryImageFor()` (`src/data/catalog/index.ts`),
   which generate local `/products/{id}-{n}.svg` paths from the static
   catalog seed data — it has no awareness that the DB has since moved to
   Cloudinary. It is not part of the regular deploy/seed pipeline
   (`prisma/seed.ts` doesn't call it, so a normal deploy or `prisma db
   seed` cannot trigger this), but if a developer ever re-runs it by hand
   against this already-migrated DB, it would either violate `ProductImage`
   uniqueness assumptions or reintroduce local-path rows, undoing this
   migration. Flagged here rather than fixed, since updating or retiring
   that script wasn't asked for and touching it now would be unrelated
   scope creep; whoever next touches product-image seeding should read
   this before running it.

**Cleanup plan (not executed — local files still exist under
`public/products/`)**: once a production deploy has been verified to
render correctly from Cloudinary (not just this local dev check), the 410
files in `public/products/` (408 migrated + 2 that were already orphaned —
`sundarban-raw-mustard-honey-500g-{1,2}.svg`, never referenced by any
`ProductImage` row) are safe to remove from the repo, freeing the
Hostinger storage this task was about — but only after also deciding what
to do with `scripts/migrate-catalog-data.ts`/`imagePathsFor()` per the
point above, since deleting the files while that script still exists
unmodified would make any future accidental re-run fail loudly (file not
found) rather than silently (which is arguably the safer of the two
failure modes, but worth deciding deliberately rather than by accident).

## 25. Email Phase 1 scope, the phone-sentinel send guard, and why the
verification/reset URLs are never built by hand

An architecture audit (recorded in conversation history) found that
`betterAuthClient.ts`'s `requestPasswordReset`/`resetPassword`/`verifyEmail`
were hardcoded stubs returning `{ ok: true }` without calling Better Auth at
all, and that Better Auth itself had no `sendResetPassword`/
`sendVerificationEmail` callbacks configured — every auth email flow was a
no-op. Phase 1 (this entry) implements only the SMTP foundation and these
two Better Auth flows; order/reseller lifecycle emails were audited and
scoped for a later phase, not built here.

**Two independent mailbox identities, not one.** Hostinger provides
`noreply@bitoron.bd` and `info@bitoron.bd` as separate mailboxes, each
presumably with its own SMTP password — `smtpClient.ts` therefore keeps two
independent credential sets (`SMTP_SYSTEM_USER`/`PASS`,
`SMTP_SUPPORT_USER`/`PASS`) and two lazily-created transporters, rather than
one shared login with a rewritten `From` header. Phase 1 only ever sends as
`system` (`noreply@`); `support` exists now so a later phase (e.g. an
admin-initiated email to a reseller) doesn't need a `smtpClient.ts` change,
just a `sender: "support"` argument.

**Reset/verification URLs are Better Auth's own, not reconstructed.**
`emailAndPassword.sendResetPassword`'s callback receives an already-built
`url` (`{baseURL}/reset-password/{token}?callbackURL=...`) that, when
visited, redirects the browser to `{callbackURL}?token=...`. Passing
`redirectTo: "/reset-password"` from `betterAuthClient.ts`'s
`requestPasswordReset()` calls makes that final redirect land exactly on
our existing `/(auth)/reset-password` page, which already reads
`searchParams.token` — no route or page changes were needed. Verification
email links point straight at our `/(auth)/verify-email?token=...&callbackURL=...`
page by Better Auth's own default (no `redirectTo` needed there). Both were
confirmed by reading the installed `better-auth` package's route source
rather than assumed — the templates render whatever `url` they're handed,
they never construct one themselves.

**Phone-sentinel guard, not a schema/config gate.** Bitoron issues a
synthetic `{phone}@phone.bitoron.bd` email (`isPhoneEmail()`,
`src/lib/auth/validation.ts`) for customers who register without a real
email. `sendOnSignUp: true` means Better Auth calls
`sendVerificationEmail` for every signup regardless — the callback itself
checks `isPhoneEmail(user.email)` and returns immediately without sending
or logging anything for sentinel addresses. The same guard is in
`sendResetPassword`. This was chosen over *not* setting `sendOnSignUp`
(which would mean no verification email is ever sent automatically, for
anyone) because the guard makes `sendOnSignUp: true` safe outright: a real
email gets a real verification email, a phone-only signup produces zero
SMTP calls and zero `EmailLog` rows — verified directly (registered one of
each, checked server logs and the `EmailLog` table).

**`requireEmailVerification` stays `false`, deliberately.** Setting it
`true` would block login for any unverified account — including every
phone-only customer, who by definition never receives a verification email
at all. Verification is informational only in this phase; nothing in the
app currently checks `user.emailVerified` to gate access.

**Enumeration safety relies on Better Auth's own behavior, not new code.**
Better Auth's `/request-password-reset` endpoint always returns the same
200/generic-message response whether or not the email matches a user, and
simulates the verification-token/DB-lookup work for a miss to resist timing
analysis — confirmed by reading the endpoint source, not assumed.
`sendResetPassword` (this app's callback) is only ever invoked for a real
match, so `betterAuthClient.ts`'s `requestPasswordReset()` returns
`{ ok: true }` unconditionally rather than branching on the result, so a
network-level exception can't leak a different code path either. Verified:
a request for a nonexistent email produces the identical UI and zero
`EmailLog` rows.

**Never verified against real Hostinger credentials.** All verification
above used a deliberately unreachable `SMTP_HOST` (`.env`, gitignored) —
proving the failure path (200 response, no crash, `EmailLog` FAILED row,
transport error only — never the password — in server logs) and the
correct-recipient/correct-template attempt, but not actual mail delivery.
`SMTP_SYSTEM_PASS`/`SMTP_SUPPORT_PASS` are blank in `.env` pending real
mailbox passwords.

## 26. Reseller profit settlement: accrue-then-release, not instant credit —
why, and what protects against double-crediting the wrong wallet

An audit (recorded in conversation history) found the single most severe
gap in the platform: `Order.resellerProfit` was computed and displayed
everywhere but never converted into a real, withdrawable `WalletTransaction`
— `WalletTransactionType` had no "profit" case at all, and
`OrderService.settleOrder()` (the only function that touched anything
adjacent) was unreachable from any live UI and only ever handled the
security deposit, never profit. This entry records the design actually
implemented, and why each piece is shaped the way it is.

**Accrue-then-release, not instant crediting.** `DELIVERED` is not a final
state in the current `OrderStatus` machine — an order can still be
disputed. Crediting profit as instantly spendable at delivery risks a fast
withdrawal clearing before a dispute resolves. Instead: a `reseller_profit`
`WalletTransaction` is written with `status: PENDING` on delivery (counts
toward `lifetimeEarnings`, never `availableBalance`); an admin action
(`ResellerEarningsService.releaseMaturedProfit()`, exposed as a "Release
Matured Profits" button on `/admin/wallets` — manual for MVP, callable from
a future scheduled job unchanged) transitions matured entries to
`COMPLETED` after a clearance window. The window length is a business
decision, not a technical one — stored as the `reseller_profit_clearance_days`
`SystemSetting` (default 7), following the exact pattern already used for
the reseller deposit default, specifically so it's admin-editable without a
deploy.

**Wallet owner is resolved via `resellerId → Reseller.userId`, never
`Order.userId` — traced and confirmed with a real order, not assumed.**
`Order.userId` is the order's *owner* — for a reseller-self-submitted order
that's genuinely the reseller's own account, but for a storefront order
attributed via a referral code (`checkoutActions.ts`'s after-the-fact
`resellerId` update) it's the *customer's* account. Verified live using an
existing referral-attributed order (`Order.userId` ≠ `Reseller.userId`):
delivering it credited the reseller's wallet, confirmed by checking which
wallet the resulting `WalletTransaction.walletId` actually belonged to, not
just that *a* transaction was created.

**Three independent layers against double-crediting, not one.** (1) A
structural guard in `orderService.updateOrderStatus()`: only a genuine
`currentStatus !== "DELIVERED" && newStatus === "DELIVERED"` transition
accrues — re-saving an order that's already `DELIVERED` (e.g. an admin
re-clicking, or the UI's own "only send status if it changed" optimization
means this mostly can't even reach the server, but a raw retried request
still could) is a no-op. (2) A defensive existence check
(`findLedgerEntryByOrderAndType`) before inserting, inside the same
transaction. (3) A new `@@unique([orderId, type])` constraint on
`WalletTransaction` — the real backstop, verified by attempting a raw
duplicate insert directly against the database (bypassing the application
entirely), which Postgres correctly rejected with a unique-violation error.
Checked before adding this constraint that no existing transaction type
legitimately inserts more than once per `(orderId, type)` pair — `hold`
already follows a find-then-update pattern for the exact same reason, so
this formalizes an invariant that was already implicit.

**Atomicity**: the profit-accrual write happens inside the *same*
`prisma.$transaction` that updates the order's status — reusing exactly the
transaction boundary already used for the security-deposit hold/release
transition on the same code path. This required `PrismaWalletRepository.appendLedgerEntry()`
to accept an optional external transaction client (it previously always
opened its own, which would have made the order-status write and the
profit-credit write two separate, non-atomic operations — a crash between
them would have left an order marked `DELIVERED` with no corresponding
ledger entry, silently losing the reseller's earnings).

**Reversal exists as a capability, not a wired trigger.** `ResellerEarningsService.reverseAccruedProfit()`
(`PENDING → REVERSED`, audit-logged) is implemented because a `PENDING`
entry can only safely be released or reversed, never left ambiguous — but
nothing calls it yet. The current `OrderStatus` state machine has no
transition representing a *post-delivery* return (`DELIVERED`'s only next
state is `CLOSED`, itself unreachable from any live path); `CANCELLED` and
`RETURNED` are both only reachable *before* `DELIVERED`, so an order that
takes either path never accrued profit in the first place — nothing to
reverse. Wiring a real post-delivery-return status transition is a
follow-on decision for whoever owns that product call, not assumed here.

**Reports were deliberately left untouched.** `reportActions.ts` still sums
`Order.resellerProfit` directly — "how much profit has this business
generated" is intentionally a different question from "how much can this
reseller withdraw right now," and conflating them would make a report for
a past period change retroactively as profit clears. `Order.resellerProfit`
(the snapshot) and the `reseller_profit` ledger entry it produces (the
payout mechanism) are related but deliberately separate sources of truth.
