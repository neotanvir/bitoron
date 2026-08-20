# Bitoron Phase 4B — Launch Fix Implementation Plan

**Status:** DRAFT — audit only, no code/schema/seed changes made. Waiting for approval before implementation.
**Base commit:** `85bd45d` (Phase 4A launch-blocker fixes)

---

## P0 — Authenticated reseller placing an order via the normal product page is not attributed as a reseller sale

### Summary

When a user who holds an **ACTIVE `RESELLER`** role is logged in and places an order the normal storefront way — product page → cart → `/checkout` — the resulting `Order` row has `resellerId = null`. It is created and treated exactly like an anonymous guest or plain-customer order. Only the reseller's **own dashboard** order-creation form ("Place Customer Order" on `/reseller`) correctly attributes `resellerId`.

Consequence, confirmed by tracing every downstream consumer of `Order.resellerId`:

- The order never appears in that reseller's "My Customer Orders" list.
- Admin Orders shows `source: "WEBSITE"` instead of "Reseller Sale" for this order.
- No reseller name/code is attached anywhere the admin can see.
- The reseller earns **zero profit** on this order — profit accrual on delivery is entirely gated on `existing.resellerId` being set.
- Reseller-specific notification handling doesn't apply (though, as detailed below, the reseller still receives the plain buyer notification since they *are* `Order.userId` — this one channel isn't silently lost, but everything else is).

### Root cause

**File:** [src/app/actions/storefront/checkoutActions.ts](src/app/actions/storefront/checkoutActions.ts), function `submitStorefrontOrderAction`.

```ts
const identity = await tryGetAuthenticatedUser();
let resolvedUserId: string;

if (identity) {
  resolvedUserId = identity.id;
} else {
  // guest fallback...
}
```
(lines ~103–119)

`identity` — the result of `tryGetAuthenticatedUser()` — already carries `roles: string[]` (see [serverAuth.ts:35-38](src/lib/auth/serverAuth.ts:35), `AuthenticatedUser extends AuthIdentity { roles: string[]; permissions: string[] }`). **`roles` is never read.** The function uses `identity.id` only, to resolve who the buyer is.

Reseller attribution is handled entirely separately, later in the same function (lines ~186–190):

```ts
let resolvedResellerId: string | null = null;
if (input.resellerCode && input.resellerCode.trim()) {
  const lookup = await lookupResellerByCodeAction(input.resellerCode);
  resolvedResellerId = lookup.reseller?.id ?? null;
}
```

This block was written for exactly one scenario: **a customer typing someone else's referral code** at checkout (see the `resellerCode` field's doc comment on `StorefrontCheckoutInput`, and `CheckoutClient.tsx`'s "Reseller Code (optional)" field). It was never designed to answer "is the person checking out themselves a reseller?" — that question is never asked anywhere in this file. There is no code path in `submitStorefrontOrderAction` that looks up `prisma.reseller.findUnique({ where: { userId: identity.id } })` the way the dashboard flow does.

So: a logged-in reseller who simply buys something the normal way, without manually typing their *own* referral code into the optional field (which nothing prompts them to do, and which would be a strange thing for a user to think to do for their own purchase), gets `resolvedResellerId = null`, and the order is created as an ordinary customer order.

### Why this specific bug exists (design history)

This is not a typo — it's a **gap between two independently-built order-creation paths that were never reconciled**:

1. **Reseller dashboard path** (`createResellerOrderAction`, [src/app/actions/reseller/orderActions.ts:120-135](src/app/actions/reseller/orderActions.ts:120)) was built for the reseller to place an order *on behalf of a separate customer*. It correctly derives the reseller from the session:
   ```ts
   const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);
   const reseller = await prisma.reseller.findUnique({ where: { userId: user.id } });
   if (!reseller) return { success: false, error: "Active reseller profile required..." };
   if (reseller.status !== "ACTIVE") return { success: false, error: `...currently ${reseller.status}...` };
   ```
   Here, `Order.userId` = the reseller's own account (the reseller is the system-of-record "buyer" for FK purposes, since the real end customer has no account), and `Order.resellerId` = that same reseller's id. This is the "Type A" order shape documented in this session's earlier audits.

2. **Storefront checkout path** (`submitStorefrontOrderAction`) was built for an anonymous or logged-in **retail customer**, with reseller attribution bolted on afterward purely as an optional referral-code mechanism (a "Type B" order: `Order.userId` = the real customer, `Order.resellerId` = a *different* person who referred them, resolved via a code, never the session).

Nobody asked the third question: **what happens when the person authenticated in the storefront session is themselves a reseller, buying without typing a code?** Neither path was built to answer it, and no test or review caught the gap because it sits exactly between the two flows' assumptions.

### Can an authenticated reseller "accidentally" reach the normal guest checkout path?

**Yes, trivially — there is no gating at all.** [src/app/checkout/page.tsx](src/app/checkout/page.tsx) renders `CheckoutClient` unconditionally for any visitor, authenticated or not, regardless of role. There is no redirect, no role check, no warning banner steering a logged-in RESELLER toward `/reseller`'s own order form instead. A reseller browsing the public catalog and clicking "Add to Cart" → "Checkout" lands on the exact same form a first-time guest would, with no indication that a dedicated reseller order flow exists elsewhere.

### Affected files (traced end to end)

| File | Role in the bug |
|---|---|
| [src/app/actions/storefront/checkoutActions.ts](src/app/actions/storefront/checkoutActions.ts) | **Root cause.** `submitStorefrontOrderAction` resolves buyer identity but never checks/derives reseller status from it. |
| [src/app/checkout/page.tsx](src/app/checkout/page.tsx) / [src/components/checkout/CheckoutClient.tsx](src/components/checkout/CheckoutClient.tsx) | No role gating or steering — confirms a reseller can freely reach this path. |
| [src/lib/services/orderService.ts](src/lib/services/orderService.ts), `placeOrder()` | Downstream consumer of `resellerId`. Its `resellerId` branch (MSP floor enforcement, reseller-cost-basis profit calc, and — since the Phase 4A fix — the `WalletService.validateOrderPlacement`/`holdAmount` security-deposit hold) only activates when `resellerId` is passed in. Currently `submitStorefrontOrderAction` never passes it (attribution is applied via a separate post-creation `prisma.order.update`, see below) — this needs to be reconsidered for the self-checkout case specifically (see Open Design Question below). |
| [src/app/actions/reseller/profileActions.ts:302](src/app/actions/reseller/profileActions.ts:302) | "My Customer Orders" data source (`getResellerDashboardData`). Queries `prisma.order.findMany({ where: { resellerId: record.id } })` — strictly by `resellerId`, never falls back to `userId`. Confirms the order is invisible to the reseller regardless of the fact that `Order.userId` is their own account. |
| [src/app/actions/admin/orderActions.ts](src/app/actions/admin/orderActions.ts) | `getAdminOrdersAction`'s reseller-scoping filter (`where.resellerId = reseller?.id ?? "__none__"`, ~line 117) and `mapPrismaOrderToAdminOrder`'s `source: o.resellerId ? "RESELLER" : "WEBSITE"` (~line 46) — both read `resellerId` directly, so both misreport this order. |
| [src/lib/services/OrderNotificationService.ts](src/lib/services/OrderNotificationService.ts) | Reads `order.reseller` relation for the separate-reseller-recipient branch (`order.reseller && order.reseller.userId !== order.userId`). With `resellerId = null`, this branch never fires — but see Financial/Notification impact below, this specific channel is **not** actually lost in this bug's scenario. |
| [src/lib/finance/PrismaWalletRepository.ts](src/lib/finance/PrismaWalletRepository.ts) / [src/lib/finance/WalletService.ts](src/lib/finance/WalletService.ts) | Would only be relevant if the fix decides self-checkout reseller orders should hold a security deposit (see Open Design Question). |

### Trace: both paths, side by side

| Step | Reseller dashboard ("Place Customer Order") | Product page → cart → checkout (current, buggy) |
|---|---|---|
| Authenticated user/session | `requireRole(["RESELLER","ADMIN","SUPER_ADMIN"])` | `tryGetAuthenticatedUser()` — identity resolved, but `.roles` never inspected |
| Reseller identity derivation | `prisma.reseller.findUnique({ where: { userId: user.id } })`, explicitly checked `status === "ACTIVE"` | **None.** Only an optional, unrelated `resellerCode` string lookup for referral attribution |
| Cart | N/A — reseller enters items/customer directly into the dashboard form | Real `useCart()` client cart, submitted as `{ productId, quantity }[] ` |
| Checkout action | `createResellerOrderAction` — its own inline `prisma.$transaction`, does **not** call `orderService.placeOrder()` | `submitStorefrontOrderAction` → `orderService.placeOrder()` |
| `Order.userId` | The reseller's own account | The authenticated reseller's own account (correct, by coincidence — session resolution is identical here) |
| `Order.resellerId` | Set to the reseller's own `Reseller.id` | **`null`** — this is the bug |
| Security deposit mechanism | `depositProofStatus` gate (`resolveResellerSecurityDeposit` vs. wallet projection) — no `WalletService` ledger hold | N/A today (resellerId never reaches `placeOrder`'s resellerId branch) |
| `OrderTimeline` | Created normally, `createdBy` = reseller's user id | Created normally, `createdBy` = reseller's user id — timeline itself is fine either way, it doesn't encode attribution |
| Notification dispatch | Buyer-side dispatch reaches the reseller (they're `Order.userId`); separate reseller-recipient branch never fires because `order.reseller.userId === order.userId` (correctly skipped — would be a duplicate) | Buyer-side dispatch **also** reaches the reseller today, for the same structural reason (`Order.userId` is their account) — so this specific bug does **not** silently drop the reseller's own notification. What's lost is everything that depends on `resellerId` being set, not the notification to the reseller themselves. |
| Reseller order history ("My Customer Orders") | Shows up — query filters on `resellerId` | **Does not show up** — `resellerId` is null |
| Admin Orders — Source | "Reseller Sale" (mapped from non-null `resellerId`) | **"Website"** (wrong) |
| Admin Orders — reseller name/code | Populated (`reseller.user.name` / `reseller.referralNumber`) | **Blank** |
| Profit accrual on delivery | Runs (`existing.resellerId` truthy) — reseller earns commission | **Does not run** — reseller earns **nothing** on their own purchase-as-a-sale |

### Database impact

- No schema change is required to fix this — `Order.resellerId` already exists and is exactly the field that needs to be populated correctly.
- **Data-integrity concern for already-placed orders:** if any reseller has already checked out this way in production before this fix ships, those existing `Order` rows have `resellerId = null` and **no profit was ever accrued** for them (the accrual logic never ran, so there's no incorrect ledger entry to reverse — it's a pure omission, not a wrong value). A backfill decision is needed: either (a) leave historical orders as-is and only fix the flow going forward, or (b) identify and manually re-attribute affected historical orders (requires a data audit query: orders where `resellerId IS NULL` and `userId` belongs to a user holding an ACTIVE `Reseller` row — see Regression Tests below for the query shape). This is a business/product decision, not purely technical, and should be made explicitly before implementation, not assumed.

### Financial impact

- **Reseller commission loss**: every affected order silently pays the reseller **zero profit**, indefinitely (delivery-triggered accrual never runs without `resellerId`). This is real money the platform owes a reseller and currently does not track or pay.
- **Platform cost/profit reporting distortion**: `platformCost` is still computed and stored correctly regardless of `resellerId` (it's computed from `product.basePrice`/`cost` independent of reseller attribution), but any report that segments "reseller-sourced revenue" vs. "direct storefront revenue" undercounts reseller-sourced orders that hit this bug, making reseller program performance look smaller than it is.
- **No overpayment or double-payment risk** — this bug only ever *omits* attribution, it never fabricates or duplicates one. There is no risk of the platform paying a reseller for an order that isn't theirs.

### Security implications

- **Not a cross-account access or data-leakage issue** — no reseller can see or act on another reseller's or customer's data because of this bug; it's purely a misattribution/omission on the reseller's *own* orders.
- **Not exploitable by a malicious client** in its current (buggy) form either, since nothing is trusted from the client for attribution today — the bug is an *absence* of a check, not a broken trust boundary.
- **The fix itself must be built carefully to avoid introducing a new trust issue**, per the explicit instruction: reseller identity for this new "self-checkout" attribution path must be derived **only** from the authenticated session (`tryGetAuthenticatedUser()` → look up `prisma.reseller.findUnique({ where: { userId: identity.id } })` → require `status === "ACTIVE"`), mirroring exactly what `createResellerOrderAction` already does. Under no circumstances should a client-supplied `resellerId` (as opposed to the existing, already-safe, server-resolved `resellerCode` lookup for *referral* attribution) be accepted or trusted for this purpose.
- **Open question worth flagging as a security/business-logic edge case**: should a `PENDING`, `SUSPENDED`, or `REJECTED` reseller's storefront purchase silently fall through to being treated as an ordinary customer order (current behavior, safe default), or should it be blocked/flagged? Recommend: **silently treat as an ordinary customer order** (do not block checkout) — blocking would be new, riskier scope beyond what this P0 asks for, and `createResellerOrderAction` already independently blocks non-active resellers from the dashboard-specific flow.

### Open design question — should this order type hold a security deposit?

Two existing, materially different mechanisms already exist for reseller orders in this codebase:

1. **Deposit-proof gate** (`depositProofStatus` on `Order`) — used by `createResellerOrderAction` (the dashboard flow). No wallet ledger hold; gates order *progression* past PENDING instead.
2. **Wallet ledger hold** (`WalletService.validateOrderPlacement` + `holdAmount`, the mechanism the Phase 4A fix corrected) — used only by `orderService.placeOrder()`'s `resellerId` branch, today reachable only via `createAdminOrderAction`.

If the fix makes `submitStorefrontOrderAction` pass the self-resolved `resellerId` into `orderService.placeOrder()`'s `resellerId` parameter (the straightforward way to get MSP-floor enforcement and reseller-cost-basis profit calc applied), it will **also** activate the wallet-hold security deposit mechanism for these orders, since that's the same branch. This needs an explicit decision:

- **Option A**: Treat a reseller's storefront self-checkout exactly like an admin-created reseller order — full `placeOrder()` resellerId branch, including the wallet-hold deposit. Simplest to implement, reuses the just-fixed code path, but changes today's checkout UX for a reseller (a deposit hold could block their order if their wallet balance is insufficient, which is new friction they wouldn't hit on the dashboard flow's proof-gate mechanism).
- **Option B**: Attribute `resellerId` via the same post-creation `prisma.order.update` pattern already used for referral-code attribution (no wallet hold, no MSP floor enforcement via `placeOrder`'s branch), keeping today's checkout UX identical and only fixing the attribution/visibility bug. Simpler, lower-risk, but means self-checkout reseller orders don't get MSP-floor protection or reseller-cost-basis profit calculation the way dashboard-created orders do — profit would need to be computed the referral-code way (against `resellerPrice`) as a post-creation step too, mirroring the existing referral-attribution profit calculation in `submitStorefrontOrderAction` (lines ~246-255).
- **Option C**: Route a self-checkout reseller order through the dashboard's own deposit-proof-gate mechanism instead of either of the above, for full consistency with `createResellerOrderAction`'s existing UX. Most consistent, but the most implementation work (checkout flow would need to become deposit-proof-aware for this one case).

**Recommendation for discussion (not a decision):** Option B is the lowest-risk fix that directly closes the reported bug (attribution + visibility + profit) without changing checkout behavior for the security-deposit dimension, which the bug report didn't raise as broken. Option A or C could be a deliberate follow-up if the business wants storefront self-checkout to carry the same deposit requirement as dashboard-created orders. This should be confirmed with the business before implementation, not assumed.

### Regression tests required

1. **Core fix verification** — log in as an ACTIVE reseller, buy via product page → cart → checkout (no referral code entered). Confirm: `Order.resellerId` = that reseller's id; order appears in "My Customer Orders"; Admin Orders shows Source = "Reseller Sale" with correct reseller name/code; on delivery, profit accrues to that reseller's wallet as `PENDING`, then clears normally.
2. **Non-active reseller** — repeat with a `PENDING` or `SUSPENDED` reseller account. Confirm the order is treated as an ordinary customer order (no `resellerId`, no error, checkout still succeeds) — matches the recommended safe default above.
3. **Referral-code attribution still works, and is not confused with self-attribution** — as a plain `CUSTOMER` (not a reseller), check out with another reseller's referral code. Confirm `resellerId` = that other reseller's id, unchanged from current (already-correct) behavior.
4. **Reseller enters their own or someone else's referral code while self-checking-out** — as an ACTIVE reseller, place an order and additionally type a referral code (their own, or another reseller's) into the optional field. Decide and verify the expected precedence (recommend: self-identity always wins — a reseller's own purchase should never be attributable to a different reseller via a typed code) and confirm the implementation matches whatever is decided.
5. **Guest checkout unaffected** — confirm an anonymous guest checkout still produces `resellerId = null` (or a referral-code-derived value) exactly as today; the fix must not regress the guest path.
6. **Ordinary logged-in customer unaffected** — confirm a `CUSTOMER`-role account with no reseller profile checks out exactly as today.
7. **Notification correctness** — for the self-checkout reseller order, confirm the reseller receives exactly one buyer-side notification bundle (in-app + email if provided + SMS-abstraction no-op) and does **not** also receive a duplicate "reseller recipient" notification (the existing `order.reseller.userId !== order.userId` guard must continue to prevent this once `resellerId` is correctly populated).
8. **Admin-created order path unaffected** — confirm `createAdminOrderAction`'s existing resellerId handling (and the Phase 4A wallet-hold fix) is untouched by this change.
9. **Reseller dashboard order creation unaffected** — confirm `createResellerOrderAction` continues to work exactly as before; this fix must not touch that file's logic.
10. **RBAC unaffected** — confirm no role/permission boundary changes anywhere; this is purely an identity-derivation and attribution fix.
11. **Financial idempotency** — place a self-checkout reseller order, move it through DELIVERED, confirm exactly one `reseller_profit` ledger entry is created (no duplicate), consistent with the existing three-layer idempotency guard in `OrderService.updateOrderStatus`.
12. **(If Option A is chosen)** Security-deposit hold correctness for self-checkout orders — repeat the Phase 4A regression test (§3.4 of the QA checklist) specifically for this new order-creation path: confirm the hold ledger entry references the real `Order.id` and transitions correctly through SHIPPED/CANCELLED.
13. **Historical data audit** (before deciding on backfill) — run a read-only query identifying any existing orders where `resellerId IS NULL` and `userId` belongs to a user with an ACTIVE `Reseller` row, to quantify how many past orders (if any) are affected in production, before deciding whether a backfill is warranted.

---

## Other findings in this pass

None — this session's investigation was scoped entirely to the reported P0. No other new issues were found while tracing these files; existing known items (courier status/location UI, SMS/courier API deferral, etc.) remain as previously documented in `Bitoron_Manual_Operations_Production_Audit.md` and are out of scope here.

---

*This document is a read-only investigation and implementation plan. No code, schema, or seed data was changed while producing it. Waiting for approval before implementation.*
