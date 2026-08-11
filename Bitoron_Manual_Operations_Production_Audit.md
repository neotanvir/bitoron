# Bitoron Manual Operations Production Readiness Audit

**Audited commit:** `db376ed`
**Audit type:** Read-only. No code, migrations, or config were modified.
**Business context:** Launch with manual courier operations (no courier API), no SMS integration. Customer phone is mandatory, customer email is optional. Internal/admin order-notification email is mandatory. Courier assignment/tracking/status is entered manually by admin.

---

## 1. Customer Order Flow

### Current state

**Storefront checkout (guest or logged-in customer)** — [CheckoutClient.tsx](src/components/checkout/CheckoutClient.tsx), [checkoutActions.ts](src/app/actions/storefront/checkoutActions.ts)

- Contact form ([ContactInfoForm](src/components/checkout/ContactInfoForm.tsx)) collects `fullName`, `phone`, and **`email`** (optional, validated as a well-formed address only if non-blank — [validation.ts:18](src/lib/checkout/validation.ts:18)).
- **The `email` field is collected in the UI but never sent to the server.** [CheckoutClient.tsx:144-152](src/components/checkout/CheckoutClient.tsx:144) builds the `shippingAddress` payload passed to `submitStorefrontOrderAction` with `fullName, phone, line1, line2, city, district, postcode` — **no `email` key at all**. `StorefrontCheckoutInput.shippingAddress` ([checkoutActions.ts:50-58](src/app/actions/storefront/checkoutActions.ts:50)) has no `email` field either, and the `Address` Prisma model has no `email` column ([schema.prisma:512-533](prisma/schema.prisma:512)). Whatever the customer types is discarded client-side.
- Guest checkout resolves every unauthenticated order to one shared system user with the literal email `guest@bitoron.bd` ([checkoutActions.ts:100-110](src/app/actions/storefront/checkoutActions.ts:100)). This sentinel is explicitly excluded from all notification channels in `OrderNotificationService` ([OrderNotificationService.ts:17](src/lib/services/OrderNotificationService.ts:17)).
- Logged-in customer checkout uses `User.email` (nullable, set only at registration — see §7) — never a per-order value.
- Net effect: **no guest order can ever have a real, order-specific email on file**, regardless of what the customer types at checkout. Only a *registered* customer who supplied an email at signup gets email notifications, and only for orders placed while logged in.
- Phone is mandatory in both the checkout form (`ContactInfoForm`) and the `User`/`Address` schema (`phone String @unique` / `phone String`, non-nullable) — consistent with the phone-mandatory operating model.
- Price/cost are always re-resolved server-side from the database ([checkoutActions.ts:113-169](src/app/actions/storefront/checkoutActions.ts:113)) — a tampered client request cannot buy at an arbitrary price. Idempotency key + `@@unique` constraint prevents duplicate orders from a double-click or retry ([checkoutActions.ts:18-35](src/app/actions/storefront/checkoutActions.ts:18), [schema.prisma:576](prisma/schema.prisma:576)).
- Atomic inventory deduction and MSP-floor checks run inside `OrderService.placeOrder` ([orderService.ts:35-199](src/lib/services/orderService.ts:35)).
- Delivery fee is always server-resolved via the shared `calculateDeliveryFee()` ([calculator.ts](src/lib/delivery/calculator.ts)), reading admin-configured zone rates — never trusts a client-submitted number.
- Only Cash on Delivery is enabled; SSLCommerz/Stripe are declared in the UI as **disabled, "coming soon"** options ([paymentMethods.ts:9-28](src/lib/checkout/paymentMethods.ts:9)) — customers cannot select them today. No `Payment` row is ever written for any order (grep confirms zero `prisma.payment.create` call sites) — consistent with COD-only, no online gateway.
- **Reseller-attributed orders** (referral code at checkout): resolved server-side only via `lookupResellerByCodeAction` (ACTIVE resellers only), applied as a post-creation `Order` update — an unknown/inactive code silently fails to attribute rather than blocking checkout ([checkoutActions.ts:171-263](src/app/actions/storefront/checkoutActions.ts:171)).

**Reseller-panel orders** — [reseller/orderActions.ts](src/app/actions/reseller/orderActions.ts)

- Separate code path from storefront checkout (does not call `OrderService.placeOrder`); enforces `sellingPrice >= minSellingPrice >= unitCost` pricing invariants and atomic per-variant stock deduction inside its own `prisma.$transaction` ([reseller/orderActions.ts:197-292](src/app/actions/reseller/orderActions.ts:197)).
- No email field for the end customer at all here (reseller enters only `customerName`/`customerPhone`) — by design, since the reseller is the account of record.

### Can a real customer place an order today?

**Yes, functionally** — a guest or logged-in customer can complete checkout (address, COD, optional coupon, optional reseller code) and the order is correctly created, priced, and inventory-deducted. **However, no guest customer's email is ever captured or usable**, and email notifications will silently never fire for guest orders even if the customer explicitly wants them (they type an email, but it's a UI dead end).

### Blockers / risks / missing operational features

- **P0** — Checkout collects a customer email but discards it before submission; no way to give a guest order a real, order-specific email. Violates "if customer provides email, send customer emails."
- **P1** — Payment method selector shows SSLCommerz/Stripe as visible-but-disabled; acceptable for launch but should be hidden entirely if there's no near-term plan to enable them, to avoid customer confusion.
- **P2** — Reseller-code entry at checkout is free-text with no live validation/autocomplete; an invalid code fails silently (no attribution, no error) — acceptable but worth a UX note for support tickets ("my reseller code didn't work").

---

## 2. Admin Order Operations

### Current state

- **Order dashboard**: [admin/orders/page.tsx](src/app/admin/orders/page.tsx) + [OrdersManager.tsx](src/components/admin/orders/OrdersManager.tsx), backed by `getAdminOrdersAction` ([orderActions.ts:97-166](src/app/actions/admin/orderActions.ts:97)) — lists all orders (ADMIN/SUPER_ADMIN full access; MANAGER read-only operational access; RESELLER/CUSTOMER scoped to their own data even if calling the action directly).
- **Order detail** ([OrderDetailModal.tsx](src/components/admin/orders/OrderDetailModal.tsx)): customer info, address, courier + tracking number, deposit-proof verify/reject, real `OrderTimeline` history (`OrderTimelineView`), and a structured note thread (`OrderNoteThread`) — replacing an earlier flattened-text notes field.
- **Order edit** ([OrderEditModal.tsx](src/components/admin/orders/OrderEditModal.tsx)): status (dropdown restricted to valid forward transitions only, via `VALID_ORDER_TRANSITIONS`), courier company + tracking number, and an internal note with an optional "share with reseller" toggle — all via `updateAdminOrderDetailsAction` ([orderActions.ts:367-441](src/app/actions/admin/orderActions.ts:367)).
- **Admin-created orders** ([createAdminOrderAction](src/app/actions/admin/orderActions.ts:227)): reuses the same `orderService.placeOrder` pipeline as storefront/reseller checkout (same MSP checks, same inventory deduction) — no separate, divergent code path.
- **Status transitions** are enforced by a strict state machine ([orderLifecycle.ts](src/lib/admin/orderLifecycle.ts)) both client-side (dropdown options) and server-side (`OrderService.updateOrderStatus` throws on an invalid transition).
- **Order notes** ([orderNoteActions.ts](src/app/actions/orders/orderNoteActions.ts)): ADMIN/SUPER_ADMIN see everything; MANAGER and RESELLER only see notes marked `isPrivate: false` (operational); MANAGER can only ever author visible/operational notes, never private admin-only ones.
- **Customer communication**: none beyond the automated status-change emails (§5) — there is no admin-initiated "message the customer" UI (email or SMS). Given phone is mandatory and SMS is explicitly out of scope for this launch, admin/customer communication is expected to happen by phone call outside the system — acceptable for a manual-ops launch, but worth stating explicitly since it's not visible anywhere in the UI.
- **Reseller communication**: the shared `OrderNoteThread` (admin ↔ reseller) plus automated deposit-proof verify/reject emails ([orderActions.ts:498-522](src/app/actions/admin/orderActions.ts:498)) cover this reasonably well.

### Can an admin operate daily orders manually?

**Yes.** The dashboard, timeline, notes, status transitions, and courier/tracking fields together are sufficient for a human to run the full manual fulfillment loop (see §3 for the gaps specific to courier granularity).

### Risks / gaps

- **P1** — No admin-facing UI for directly messaging a customer (email or otherwise) from the order screen; all customer contact happens by phone, outside the app. State this as an intentional operating decision, not a bug, but confirm it's actually intended.
- **P2** — `OrderDetailModal`'s courier/tracking fields are read-only display; editing requires opening the separate `OrderEditModal`. Minor workflow friction, not a blocker.

---

## 3. Manual Courier Workflow

### Current state

The schema already has a dedicated `CourierTracking` model ([schema.prisma:690-704](prisma/schema.prisma:690)): `courierName`, `trackingNumber`, `status` (free-text), `location` (optional), `updatedAt`, `createdAt`, indexed by `orderId` and `trackingNumber`.

What's wired up today, via `updateAdminOrderDetailsAction` ([orderActions.ts:385-410](src/app/actions/admin/orderActions.ts:385)):

| Capability | Status |
|---|---|
| Store courier name | ✅ Yes — dropdown from `COURIER_COMPANIES` ([couriers.ts](src/lib/admin/couriers.ts)), editable via `OrderEditModal` |
| Store tracking number | ✅ Yes — free-text field, editable via `OrderEditModal` |
| Add courier notes | ⚠️ Partial — no dedicated "courier note" field; the general `OrderNote` thread can be used, but it's not courier-specific and isn't linked to a `CourierTracking` row |
| Update delivery status | ❌ No UI — `CourierTracking.status` is hardcoded to `"Assigned"` on first creation ([orderActions.ts:401-408](src/app/actions/admin/orderActions.ts:401)) and is **never updated again** by any code path. There is no field/control anywhere to set it to e.g. "Picked up," "In transit," "Out for delivery," "Delivered," "Failed attempt." |
| Store delivery location | ❌ No UI — the `location` column exists on `CourierTracking` but nothing ever writes to it |
| Communicate delivery updates through timeline | ⚠️ Partial — `OrderTimeline` only records **Order.status** transitions (PENDING → PROCESSING → SHIPPED → DELIVERED → …), not courier-specific sub-states. A customer/reseller sees "Shipped," not "Out for delivery" or a courier's real tracking status. |

The standalone `/admin/courier` page ([admin/courier/page.tsx](src/app/admin/courier/page.tsx)) is explicitly a placeholder ("Coming soon" badge, "Courier management is on the way") — it only lists the static `COURIER_COMPANIES` array and describes *future* API/tracking/zone features. It has no read or write access to the real `CourierTracking` table at all.

`OrderService` also has a **dead** `updateCourierTracking()` / `getCourierTracking()` pair ([orderService.ts:496-546](src/lib/services/orderService.ts:496)) that only reads/writes an in-memory array (`private static trackings: CourierTracking[] = []`) — never persisted, never called from any server action. This looks like a leftover from an earlier mock-repository phase and is not on the live path at all (the live path is entirely inside `updateAdminOrderDetailsAction`'s direct `prisma.courierTracking.*` calls).

### Missing UI/data for the manual courier workflow

- **P1** — No way to update `CourierTracking.status` past its hardcoded initial `"Assigned"` value, and no way to set `location`. For a manual-ops launch where the admin *is* the tracking system, this is the single biggest gap in the courier area — admin can record "which courier, what tracking number" but not "where is it now."
- **P2** — No courier-specific note field distinct from the general order note thread.
- **P2** — The dead in-memory `OrderService.updateCourierTracking`/`getCourierTracking` should eventually be removed or reconnected — currently harmless (unreferenced) but a maintenance trap for anyone who finds it and assumes it's live.

---

## 4. Mandatory Internal Order Email Receiver System

### Current state

**This does not exist today in any form.** Specifically:

- `OrderNotificationService.notifyAdminTier()` ([OrderNotificationService.ts:169-191](src/lib/services/OrderNotificationService.ts:169)) fans out to every user holding `ADMIN`/`SUPER_ADMIN`/`MANAGER` — but **only as an in-app `Notification` row**. It never calls `sendEmail()`. So today, an order being placed or cancelled produces zero outbound email to anyone on the business side — only a bell-icon notification inside the admin panel, which only fires for `PENDING` (new order) and `CANCELLED` per `STATUS_COPY`'s `notifyAdmins: true` flags ([OrderNotificationService.ts:34-82](src/lib/services/OrderNotificationService.ts:34)).
- There is no `SystemSetting` key today for admin/internal receiver emails (`grep` across the codebase for `SystemSetting` usage shows only delivery charges, reseller deposit default, and profit clearance days — no email-recipient setting).
- There is no internal/business-facing email template — the only order-related template is `orderStatusUpdateTemplate` ([orderStatusUpdate.ts](src/lib/email/templates/orderStatusUpdate.ts)), which is written for the *customer* ("We've received your order…") and is unsuitable as-is for an internal ops notification (no order economics, no admin-panel deep link, no per-item breakdown).
- `sendTestEmailAction` ([settingsActions.ts:169-210](src/app/actions/admin/settingsActions.ts:169)) proves SMTP itself is wired and working (two sender identities, `EmailLog` audit trail) — the gap is purely "nobody configured a mandatory internal recipient list, and nothing calls `sendEmail()` for new orders."

### Recommended implementation approach (not implemented — for planning only)

1. **Storage**: a new `SystemSetting` key (e.g. `order_notification_receiver_emails`), value = JSON array of email strings — no migration needed, `SystemSetting.value` is already `Json`. Mirrors the exact pattern already used for delivery charges / deposit defaults ([settings.ts](src/lib/delivery/settings.ts), [depositSettings.ts](src/lib/reseller/depositSettings.ts)).
2. **Access control**: read/write restricted to `SUPER_ADMIN`/`ADMIN` only (reuse `requireRole(["ADMIN", "SUPER_ADMIN"])`, matching every other settings action) — MANAGER should not be able to change who receives order notifications, consistent with MANAGER's read-only operational scope elsewhere.
3. **Audit logging**: every change logged via the existing `AuditLogService.logAction()` with `action: "ORDER_NOTIFICATION_RECEIVERS_UPDATED"`, `targetType: "SystemSetting"` — identical pattern to `DELIVERY_CHARGES_UPDATED` etc. ([settingsActions.ts:57-63](src/app/actions/admin/settingsActions.ts:57)).
4. **UI**: a small settings panel (e.g. under `/admin/settings`, alongside delivery/reseller settings) — an editable list of email addresses, each validated with the existing `emailError()` helper ([validation.ts](src/lib/auth/validation.ts)), with add/remove controls. Multiple receivers = just multiple entries in the JSON array.
5. **Template**: a new internal-facing template (distinct from the customer one) — order number, customer name/phone, items, total, courier/reseller attribution, and a direct admin-panel link — sent via the existing `sendEmail()` with `sender: "system"`.
6. **Dispatch point**: extend `notifyAdminTier()` (or add a sibling function called from the same place in `dispatchOrderTimelineNotification()`) to, in addition to the existing in-app fan-out, read the `order_notification_receiver_emails` setting and email every address in it — independently of whether any individual admin user has an email on file. This decouples "who gets the internal order email" from "who has an ADMIN/SUPER_ADMIN/MANAGER role" (a business inbox or a non-login stakeholder can be a receiver).
7. **Fire on**: new order placed (`PENDING`) at minimum, per the business requirement; optionally extend to `CANCELLED`/`RETURNED`/`REFUNDED` for operational visibility, reusing the `notifyAdmins` flag already on `STATUS_COPY`.
8. **Failure handling**: follow the existing fire-and-forget, never-throws contract (`sendEmail()` never throws; wrap in the same `.catch(console.error)` pattern already used everywhere in `OrderNotificationService`) so a receiver-email failure can never block order placement.

This is additive only — no schema migration, no changes to existing notification behavior, and no risk to the Phase 3B dispatch architecture.

---

## 5. Notification System (Phase 3B review)

### Current state

- `OrderTimeline` is the single source of truth for dispatch — one call site (`dispatchOrderTimelineNotification`) per timeline row, called from exactly three places: `OrderService.updateOrderStatus`, `createAdminOrderAction`, `submitStorefrontOrderAction`/`createResellerOrderAction` (order creation) ([OrderNotificationService.ts:193-282](src/lib/services/OrderNotificationService.ts:193)).
- **Idempotency**: keyed on `Notification.data.timelineEntryId` via an existence check before every send (`alreadyDispatched()`, [OrderNotificationService.ts:94-103](src/lib/services/OrderNotificationService.ts:94)) — no DB unique constraint backs this (relies on the JSON-path query alone), which is weaker than the `@@unique([orderId, type])` constraint the wallet ledger uses for its own idempotency, but is adequate given there is exactly one call site per event.
- **Customer**: in-app + email (skipped for guest sentinel and phone-derived synthetic addresses) + SMS (currently always a no-op, see below).
- **Reseller**: in-app only, and only when `order.reseller.userId !== order.userId` (correctly distinguishes a reseller-panel order, where the reseller *is* the buyer, from a storefront order merely attributed to them).
- **Admin**: in-app only (see §4 — no email).
- **Duplicate prevention**: the DELIVERED double-notification bug (two independent trigger paths — a direct `NotificationService` call plus an `eventBus.publish`) has been structurally eliminated; `eventBus` subscribers for `ORDER_PLACED`/`ORDER_DELIVERED` were removed along with their only publishers ([NotificationService.ts:13-42](src/lib/services/NotificationService.ts:13)).
- **Failure handling**: every dispatch call site wraps `dispatchOrderTimelineNotification(...).catch(error => console.error(...))` — a notification failure can never block order placement or a status transition. `sendEmail()` itself also never throws (logs to `EmailLog` and returns `{success:false}}`).
- **SMS**: `sendSms()` ([sms/service.ts](src/lib/sms/service.ts)) is a deliberate no-op — returns `{success:false, error:"SMS provider not configured."}` whenever `SMS_PROVIDER` is unset, which is always today. This matches the "SMS-ready abstraction only, no provider now" decision exactly, and every call site already treats a failed send as a normal, silent outcome. **No architecture removal needed and none was done** — confirmed intact.

### Production risks

- **P1** — No admin email (§4) means the business has zero automated visibility into new orders unless someone is actively watching the admin dashboard. For a manual-ops launch this is the most operationally significant gap in the whole notification system.
- **P2** — Idempotency relies solely on a JSON-path existence query, not a DB constraint; a genuine race (two concurrent calls to `dispatchOrderTimelineNotification` for the same `timelineEntryId`) could theoretically produce two notifications. In practice this is guarded by there being exactly one call site per event, so risk is low but not zero.
- **P3** — `Notification.data` idempotency key is per-recipient-per-timeline-entry; if a new recipient type is added later (e.g. a courier partner), it must remember to key off `timelineEntryId` the same way — not enforced by any type system, just convention.

---

## 6. Financial Safety

### Current state

- **Ledger design**: `WalletTransaction` is append-only, keyed by `@@unique([orderId, type])` ([schema.prisma:857-878](prisma/schema.prisma:857)), and `WalletProjectionService` reconstructs every balance purely by replaying ledger entries ([WalletProjectionService.ts](src/lib/finance/WalletProjectionService.ts)) rather than trusting a mutable running-total column — this is a sound, auditable design.
- **Reseller profit accrual/reversal**: atomic with the order-status transaction, guarded by a structural idempotency check (`isEnteringDelivered` can only be true once per order, since no transition ever re-enters `DELIVERED`) plus a defensive `findLedgerEntryByOrderAndType` existence check plus the DB unique constraint — three independent layers ([orderService.ts:241-329](src/lib/services/orderService.ts:241)).
- **Withdrawals**: `WithdrawalService`/`financeActions.ts` gate payout on `availableBalance >= amount` before writing the ledger entry — standard check-then-write, executed inside the request; no visible TOCTOU gap was found in the reviewed code, but this audit did not trace every concurrent-request interleaving.
- **Refunds/settlement**: `OrderService.settleOrder()` computes `depositRefund`/`outstandingDue` deterministically from `securityDeposit` vs `deliveryCost` ([orderService.ts:429-480](src/lib/services/orderService.ts:429)) — logic is straightforward and reviewable.
- **Payment verification**: N/A today — COD only, no online gateway, no `Payment` row ever created. There is nothing to "verify" on the payment side because money changes hands physically, outside the system, exactly as expected for a manual-ops launch.

### ⚠️ P0 finding — broken security-deposit ledger linkage for admin-created reseller orders

`OrderService.placeOrder()` ([orderService.ts:69-75](src/lib/services/orderService.ts:69)) calls, when `resellerId` is present:

```ts
const result = WalletService.processOrderPlacement(
  userId,
  `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,   // <- NOT the real Order.id
);
```

`WalletService.processOrderPlacement` ([WalletService.ts:647-704](src/lib/finance/WalletService.ts:647)) then calls `this.holdAmount(userId, securityDeposit, { orderId: <that fabricated string>, ... })`, which writes a real `WalletTransaction` row of `type: "hold", status: "HELD"` to Postgres with `orderId` set to that fabricated, throwaway string — **not** the `Order.id` that `repository.createOrder()` generates moments later in the same function ([orderService.ts:145-171](src/lib/services/orderService.ts:145)).

Later, when the order transitions to `SHIPPED` or `CANCELLED`, `OrderService.updateOrderStatus()` calls `walletRepository.transitionLedgerHoldStatus(orderId, ...)` using the **real** `Order.id` ([orderService.ts:284-291](src/lib/services/orderService.ts:284)). `transitionLedgerHoldStatus` ([PrismaWalletRepository.ts:144-173](src/lib/finance/PrismaWalletRepository.ts:144)) looks up a `hold` ledger entry by that real `orderId`, finds none (it was written under the fabricated id), and **throws**:

```
Security hold transition failed: No hold ledger transaction found for order '<real orderId>'
```

Because this call happens inside `updateOrderStatus`'s own `prisma.$transaction(...)` block, the thrown error rolls back the **entire status update** — meaning **an admin cannot mark such an order SHIPPED or CANCELLED at all**; the action fails outright.

**Scope of impact**: this only triggers when `OrderService.placeOrder()` is called *with* `resellerId` set directly. Tracing every call site:
- Storefront checkout (`submitStorefrontOrderAction`) never passes `resellerId` into `placeOrder` — attribution is a separate post-creation update, so **not affected**.
- Reseller-panel orders (`createResellerOrderAction`) don't call `OrderService.placeOrder()` at all (own inline transaction, uses the deposit-*proof* gate instead of a wallet hold) — **not affected**.
- **`createAdminOrderAction` is affected**: when an admin creates an order and sets `input.resellerId` (attributing it to a reseller at creation time), it calls `orderService.placeOrder({ ..., resellerId: input.resellerId, ... })` ([orderActions.ts:299-319](src/app/actions/admin/orderActions.ts:299)) — this is the one live path that hits the bug.

**Recommendation**: fix `OrderService.placeOrder()` to write the hold ledger entry *after* `repository.createOrder()` returns, using the real `created.id`, instead of holding before the order exists. This is a pre-existing defect, not something introduced by Phase 3B — flagging here because it directly blocks fulfilling any admin-created, reseller-attributed order once it's placed.

### Can real money operations start safely?

**Mostly yes, with one fix required first.** The core ledger design (append-only, idempotent, three-layer-guarded profit accrual) is sound. The one concrete defect found — the security-deposit hold/order-id mismatch for admin-created reseller orders — is narrow in scope (one specific creation path) but **must be fixed before it's used**, since it can silently deadlock an order's fulfillment (admin literally cannot progress its status). Recommend either fixing it before launch or, as an interim mitigation, avoiding setting `resellerId` on admin-created orders until fixed (attribute after creation the same way storefront checkout does).

---

## 7. Authentication and Roles

### Current state

- Five roles: `SUPER_ADMIN > ADMIN > MANAGER > RESELLER > CUSTOMER`, ranked via `ROLE_RANK` ([rbac.ts:20-26](src/lib/admin/rbac.ts:20)), assigned through `UserRole`/`Role`/`Permission`/`RolePermission` join tables — no hardcoded role strings scattered around; every check goes through `requireRole()`/`requirePermission()` ([serverAuth.ts](src/lib/auth/serverAuth.ts)) or the pure `canManageUser()` hierarchy function ([rbac.ts:66-75](src/lib/admin/rbac.ts:66)).
- `canManageUser()` enforces the approved final hierarchy: SUPER_ADMIN acts on anyone; ADMIN acts on anyone except SUPER_ADMIN; MANAGER acts only on RESELLER/CUSTOMER/no-role — never on ADMIN, MANAGER, or SUPER_ADMIN targets. This is applied consistently to suspend/reactivate, profile edit, session revoke, and password-reset trigger (per the Phase 2C-B implementation, not re-verified line-by-line in this pass but consistent with the single shared `canManageUser` call site design).
- `getAdminOrdersAction` correctly scopes non-admin callers to their own data even when the action is invoked directly (not just through the UI) — a RESELLER always gets `where.resellerId = <their own reseller id>`, a CUSTOMER always gets `where.userId = <their own id>`, regardless of what filter object is passed in ([orderActions.ts:108-121](src/app/actions/admin/orderActions.ts:108)).
- Order status mutation (`updateOrderStatusAction`, `createAdminOrderAction`, `verifyOrderDepositProofAction`) is `requireRole(["ADMIN", "SUPER_ADMIN"])`-only — MANAGER cannot change order status or verify deposits, consistent with MANAGER's read-only operational scope.
- Order notes correctly split private (admin-only) vs operational (MANAGER/RESELLER-visible) at the query layer, not just in the UI.

### Daily-operation permission check

| Action | SUPER_ADMIN | ADMIN | MANAGER | RESELLER | CUSTOMER |
|---|---|---|---|---|---|
| View all orders | ✅ | ✅ | ✅ (read-only) | own only | own only |
| Change order status | ✅ | ✅ | ❌ | ❌ | ❌ |
| Edit courier/tracking | ✅ | ✅ | ❌ | ❌ | ❌ |
| Add private note | ✅ | ✅ | ❌ | ❌ | ❌ |
| Add operational note | ✅ | ✅ | ✅ | ✅ (own orders) | ❌ |
| Verify deposit proof | ✅ | ✅ | ❌ | ❌ | ❌ |
| View audit log | ✅ | ✅ | ❌ | ❌ | ❌ |

This matches the previously-approved Phase 2C-B/3A RBAC design and appears correctly enforced at the server-action layer (not just hidden in the UI) everywhere reviewed in this pass.

### Missing controls

- **P2** — No admin UI control to configure the mandatory internal order-notification receiver list (§4) — this is a missing *feature*, not a missing *permission boundary*; the RBAC scaffolding to gate it (`requireRole(["ADMIN","SUPER_ADMIN"])`) already exists and is trivial to reuse once the feature is built.
- **P3** — No 2FA/break-glass (explicitly out of scope per the earlier Phase 2C-A decision — not a regression, just noting it's still absent).

---

## 8. Production Missing Features — Classification

### P0 — Must fix before accepting real orders

1. **Checkout discards the customer-entered email** ([§1](#1-customer-order-flow)) — `ContactInfoForm`'s email field is never sent to `submitStorefrontOrderAction`, and there is no schema field to store a per-order/guest email even if it were sent. This directly breaks "if customer provides email, send customer emails" for every guest order.
2. **Security-deposit ledger `orderId` mismatch for admin-created, reseller-attributed orders** ([§6](#6-financial-safety)) — blocks status transitions (SHIPPED/CANCELLED) outright for any such order once placed. `orderService.ts:69-75` / `WalletService.ts:647-704` / `PrismaWalletRepository.ts:144-173`.

### P1 — Important before scaling

3. **No mandatory internal/admin order-notification email** ([§4](#4-mandatory-internal-order-email-receiver-system)) — `notifyAdminTier()` only writes in-app notifications; nobody outside the admin panel is emailed about a new order. Business requirement explicitly calls this mandatory.
4. **Manual courier delivery-status/location tracking has no UI** ([§3](#3-manual-courier-workflow)) — `CourierTracking.status` is stuck at `"Assigned"` forever; `location` is never set. Admin can record *which* courier but not *where the parcel is*.
5. **No admin-facing "message the customer" UI** ([§2](#2-admin-order-operations)) — likely an intentional manual-ops decision (phone calls), but should be explicitly confirmed rather than assumed.

### P2 — Can operate manually (workarounds exist)

6. Payment method selector shows disabled SSLCommerz/Stripe options to customers — cosmetic/confusing, not a functional blocker.
7. No courier-specific note field (general order notes can substitute).
8. Idempotency for notification dispatch relies on a JSON-path query rather than a DB constraint (low risk given single call-site design).
9. Dead in-memory `OrderService.updateCourierTracking`/`getCourierTracking` methods — harmless but should eventually be removed.

### P3 — Future improvement

10. Courier API integration (explicitly deferred by business decision).
11. SMS provider integration (explicitly deferred by business decision — abstraction confirmed intact and untouched).
12. 2FA / break-glass admin access (explicitly deferred from an earlier phase).

---

## Final Recommendation

### 1. Is Bitoron ready for real customers today?

**Not quite — two P0 fixes are needed first**, both narrow and low-risk to fix:
- Wire the checkout email field through to somewhere real (either add `email` to the guest/order-address flow, or — simpler — update the logged-in customer's `User.email` at checkout if provided and absent; guest checkout needs a schema decision, see below).
- Fix the security-deposit ledger `orderId` mismatch in `OrderService.placeOrder()` before any admin-created order is attributed to a reseller at creation time (or avoid that specific admin-panel flow until fixed).

Everything else — order creation, inventory, MSP checks, order lifecycle, RBAC, the wallet ledger's core design, and the Phase 3B notification architecture — is sound and ready for manual operations.

### 2. Minimum fixes before launch

- **P0-1**: Capture a real, order-specific email for guest checkouts (schema: either add `email` to `Address`, or introduce a lightweight `Order.contactEmail` field) and wire the existing `ContactInfoForm` value through `submitStorefrontOrderAction` → `OrderNotificationService`. For logged-in customers without an account email, offer to save the checkout email to their profile (optional, not required for launch).
- **P0-2**: Fix `OrderService.placeOrder()`'s reseller wallet-hold to use the real `Order.id`, not a fabricated placeholder.
- **P1-3**: Implement the internal order-notification receiver-email system (§4's recommended approach) — this is the business's explicit mandatory requirement and is currently fully absent.
- **P1-4**: Add a minimal `CourierTracking.status`/`location` update control to `OrderEditModal` (or a dedicated courier panel) so admin can actually reflect delivery progress, not just the initial assignment.

### 3. What can wait until after launch

- Courier API integration, SMS provider integration (both explicitly deferred by business decision, architecture already in place for future wiring).
- Hiding vs. hardening the disabled SSLCommerz/Stripe UI.
- Courier-specific note field.
- Strengthening notification idempotency with a DB constraint.
- Removing dead in-memory courier-tracking methods.
- 2FA/break-glass.

### 4. Recommended next implementation order

1. Fix the security-deposit `orderId` bug (§6) — small, contained, high-value correctness fix.
2. Wire guest/customer checkout email end-to-end (§1) — needed for the email requirement to mean anything.
3. Build the mandatory internal order-notification email system (§4) — the business's explicit hard requirement for launch.
4. Add manual courier status/location update UI (§3) — completes the manual-ops courier workflow as specified.
5. Re-run the full verification gate (`npm run lint`, `npx tsc --noEmit`, `npm run build`) and a manual end-to-end order walkthrough (guest checkout → admin fulfillment → delivered) before declaring launch-ready.

---

*This audit is read-only. No code, schema, or configuration was changed. Waiting for approval before any implementation work begins.*
