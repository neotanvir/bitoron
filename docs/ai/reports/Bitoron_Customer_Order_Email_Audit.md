# Bitoron.bd — Customer Order Email Lifecycle Audit

**Type:** Read-only audit. No code, schema, or migrations were touched; nothing was committed or pushed.
**Codebase:** commit `d579094` (post Profile Settings phase + UX cleanup).
**Method:** every claim below is traced from an actual call site (event → trigger → recipient → template → `sendEmail()`), not inferred from the existence of `EmailLog`/SMTP infrastructure. Every "CURRENT IMPLEMENTATION" line has a `file:line` citation; every "RECOMMENDATION" line is explicitly labeled as such and contains no citation, since it doesn't exist in the codebase.

---

## 1. Executive Summary

**Bitoron currently sends zero emails to customers about their orders.** Not one. There is no order-confirmation email, no shipped email, no delivered email, no cancelled email. The SMTP infrastructure (`noreply@bitoron.bd` / `info@bitoron.bd`) is real, working, and already used for four things — none of them a customer order event:

1. Password reset (`betterAuth.ts:34-55`)
2. Signup email verification (`betterAuth.ts:61-83`)
3. Email-change verification (`betterAuth.ts:90-140`, added in the Profile Settings phase)
4. A reseller-facing deposit-approved/rejected notice (`orderActions.ts:484-508`) — sent to the **reseller**, not the customer
5. An admin SMTP connectivity test (`settingsActions.ts:169-192`)

A grep for every call site of `sendEmail(` across the repository returns exactly these five, and none of them fire on `ORDER_PLACED`, a status transition, or any customer-facing order event.

What *does* exist is an **in-app notification system** (`Notification` model + `NotificationService`) that fires for order-placed, order-shipped, and order-delivered — but it's incomplete (no notification exists for cancelled/returned/refunded/closed/processing), and it has a **live, evidenced duplicate-send bug** on the DELIVERED transition (§10) that would need fixing before any email logic is modeled on it.

**Structural finding that shapes everything else in this report:** Bitoron has two distinct order-creation paths, and they are not symmetric with respect to "the customer":
- **Storefront orders** (`checkoutActions.ts`) create/use a real `User` row for the buyer — email may or may not exist on it.
- **Reseller-submitted orders** (`reseller/orderActions.ts`) attach the order to the **reseller's own** `User.id` — the end customer named in the order is only ever a name+phone on the `Address` row, never a `User`, and **never has an email address anywhere in the system.**

This means "email the customer" is not just unimplemented for reseller-submitted orders — it is currently *structurally impossible* without a data-model change, because there is no customer identity to email.

---

## 2. Existing Email Infrastructure — `src/lib/email/`

| File | Role |
|---|---|
| `service.ts` | `sendEmail()` — the one function anything should call. Never throws (`service.ts:28-51`); always logs to `EmailLog` (`service.ts:53-83`), success or failure. |
| `smtpClient.ts` | Two independent SMTP identities: `"system"` → `noreply@bitoron.bd` (`smtpClient.ts:29-33`), `"support"` → `info@bitoron.bd` (`smtpClient.ts:21-26`). One cached nodemailer transporter per identity (`smtpClient.ts:44-60`). |
| `templates/layout.ts` | Shared HTML wrapper (`layout.ts:31-69`) + `escapeHtml()` (`layout.ts:10-17`), used by every template. |
| `templates/passwordReset.ts`, `verifyEmail.ts`, `changeEmailConfirmation.ts` | Auth-flow templates. |
| `templates/depositApproved.ts`, `depositRejected.ts` | Reseller-facing, security-deposit-proof outcome. |
| `templates/testEmail.ts` | Admin SMTP connectivity check. |
| **No order-lifecycle templates exist** — no `orderConfirmation.ts`, `orderShipped.ts`, `orderDelivered.ts`, `orderCancelled.ts`, etc. anywhere under `templates/`. |

**`sendEmail()` contract** (`service.ts:28-51`):
- `try/catch` around the actual SMTP send (`service.ts:31-50`) — a failure is caught, logged, and returned as `{ success: false, error }`. It is not re-thrown.
- Every attempt — sent or failed — writes an `EmailLog` row (`service.ts:53-83`, `prisma.emailLog.create`, `service.ts:66-77`), itself wrapped in its own `try/catch` (`service.ts:63,78-82`) so a logging failure can never mask the send result or throw into the caller.
- HTML escaping: every template that interpolates a user-controlled value (name, order number, remarks) routes it through `escapeHtml()` first (e.g. `depositApproved.ts:11-12`, `changeEmailConfirmation.ts:24-25`). Confirmed present in every template read for this audit.
- `emailButton()`'s `url` argument is **not** escaped (`layout.ts:72-74`) — not a live risk today since every caller passes a Better-Auth-generated token URL, never user input, but worth noting for any future template that might pass a user-influenced URL.
- **No `Reply-To` header is ever set.** `service.ts:33-39`'s `transport.sendMail({...})` call has no `replyTo` field, and no template/call site sets one. Every email — including ones sent from the `"support"` identity — currently has no distinct Reply-To.

**Is `noreply@bitoron.bd` appropriate for customer transactional order emails?**
CURRENT IMPLEMENTATION: yes, in the sense that it's exactly the identity already used for the two other one-way, no-reply-expected customer touchpoints that exist today (password reset, `betterAuth.ts:44`; signup verification, `betterAuth.ts:71`). Order-placed/shipped/delivered emails are the same shape — informational, not conversational — so `"system"` (noreply@) is the consistent choice.
RECOMMENDATION: set `Reply-To: info@bitoron.bd` on customer order emails specifically (order emails are the one category where a customer plausibly hits "reply" — "where's my order?"). This requires adding `replyTo` support to `SendEmailInput`/`sendEmail()`, which doesn't exist today.

---

## 3. Where the Customer's Email Actually Comes From

There is no single answer — it depends entirely on which of three order-creation paths produced the order.

### 3.1 Storefront checkout, logged-in customer
`checkoutActions.ts:95-99`: `identity = await tryGetAuthenticatedUser(); resolvedUserId = identity.id`. The order's `userId` is the real, authenticated customer. Their email is whatever is on `User.email` — which is either:
- a real address (if they registered with one, or added one later via the Profile Settings phase's `ChangeEmailForm`), or
- a non-deliverable **phone-derived sentinel** (`{phone}@phone.bitoron.bd`, see `validation.ts`'s `createPhoneEmail`/`isPhoneEmail`) if they registered phone-only — which the audit confirms is the common case, since registration never requires a real email.

### 3.2 Storefront checkout, guest (not logged in)
`checkoutActions.ts:100-111`: no account, no email is ever collected. `StorefrontCheckoutInput` (`checkoutActions.ts:37-69`) has **no email field at all** — only `shippingAddress.phone`. The checkout resolves (or creates, once) a single **shared system user**, literally `email: "guest@bitoron.bd"` (`checkoutActions.ts:102,106`), and every guest order in the platform's history is attached to that one `User` row.

**This is a landmine for any future implementation**, flagged explicitly here: `"guest@bitoron.bd"` is a real `@bitoron.bd` address, so it does **not** match `isPhoneEmail()`'s sentinel check (`validation.ts`'s `isPhoneEmail` only matches the `@phone.bitoron.bd` suffix). A naive future order-confirmation implementation that checks `!isPhoneEmail(order.user.email)` before sending would treat this shared guest address as "real" and email every single guest order — from every guest, ever — into one inbox nobody monitors per-customer. Any recommendation in §7 must exclude this address explicitly, not just phone-sentinels.

### 3.3 Reseller-submitted order (`createResellerOrderAction`, `reseller/orderActions.ts:119-375`)
`Order.userId` is set to `user.id` (`orderActions.ts:230,309,322` — `user` is the *authenticated reseller's own* `User` row, resolved via `requireRole(["RESELLER","ADMIN","SUPER_ADMIN"])`, `orderActions.ts:123`). The actual end customer's `customerName`/`customerPhone` are written only onto the `Address` row (`orderActions.ts:235-236`) — **no `User` row is ever created or linked for the end customer**, and `CreateResellerOrderInput` (`orderActions.ts:21-35`) has no email field at all.

**Consequence:** for this order type, there is no customer email anywhere in the data model — not missing, not empty-string, *structurally absent*. `order.user.email` resolves to the reseller's own email, not the buyer's.

### 3.4 Admin-created order (`createAdminOrderAction`, `admin/orderActions.ts:225-336`)
The one path that *can* capture a real customer email: `CreateAdminOrderInput.email?: string | null` (`orderActions.ts:200`). It's only applied when a **new** `User` is created (`orderActions.ts:252-260`); if an existing user is matched by phone (`orderActions.ts:248-249`), the admin-entered email is silently discarded — the existing user's stored email (real or sentinel) is used instead, with no update.

### 3.5 What happens when the customer has no email
Every existing email-sending call site in the codebase already has to answer this, and they answer it the same way: check `isPhoneEmail(user.email)` and **skip sending silently** if true (`betterAuth.ts:39,66,118`; `orderActions.ts:492`). There is no fallback channel (no SMS — confirmed absent, see §9 below) and no queued/deferred retry once a real email is later added — the moment simply passes.

---

## 4. Order Confirmation — Does It Currently Exist?

**NO.** Confirmed by tracing `submitStorefrontOrderAction` (`checkoutActions.ts:73-300`) end to end: it creates the address, resolves items/pricing, calls `orderService.placeOrder()` (`checkoutActions.ts:238`), applies reseller attribution if any (`checkoutActions.ts:246-263`), and publishes `eventBus.publish("ORDER_PLACED", ...)` (`checkoutActions.ts:265-274`). At no point in this file, in `OrderService.placeOrder` (`orderService.ts:34-192`), or in the `ORDER_PLACED` event's only subscriber (`NotificationService.ts:21-32`) is `sendEmail()` called. The only thing that happens on order placement is an **in-app** `Notification` row (type `ORDER_APPROVED`, title "Order Placed" — `orderService.ts:183-189`), fire-and-forget (not `await`ed), visible only if the buyer is logged in and checks their notification bell.

**RECOMMENDATION — exact trigger point:** two viable options, in order of preference:

1. **Event-driven (preferred):** add a new subscriber to `ORDER_PLACED` inside `NotificationService.initEventListeners()` (`NotificationService.ts:17-59`) — or a new sibling service following the same pattern — that calls a new `orderConfirmationTemplate()` + `sendEmail()`. This keeps `checkoutActions.ts` and `orderService.ts` unaware of email entirely (consistent with how `eventBus.ts`'s own doc comments already describe `ORDER_PLACED` as `"ASYNC_RETRYABLE"`, `eventBus.ts:26`) and gives one place to add the guest/sentinel exclusion from §3.2/§3.5.
2. **Direct call, after commit:** inside `submitStorefrontOrderAction`, immediately after `eventBus.publish("ORDER_PLACED", ...)` succeeds (`checkoutActions.ts:274`), wrapped in the same `try/catch`-and-swallow pattern already used in every `betterAuth.ts` callback (`betterAuth.ts:34-55`).

Either way: the trigger must fire **after** `orderService.placeOrder()` has returned a committed order (not inside its transaction), matching the discipline every existing email call site already follows (see §9).

---

## 5. Shipping/Tracking Data

`CourierTracking` model exists (`schema.prisma:690-703`): `courierName`, `trackingNumber`, `status`, `location`, `updatedAt`, `createdAt`. It's real and DB-backed — populated by `updateAdminOrderDetailsAction` (`admin/orderActions.ts:371-396`), which either updates the latest tracking row or creates one, whenever an admin fills in courier/tracking fields on the order-edit UI. **This is entirely manual admin data entry** — there is no live courier API integration, no webhook, no tracking-status polling (confirmed: a repo-wide search for `webhook` returns zero matches).

**What could go in a "Your order has shipped" email today, without building courier integration:**
- `courierName` and `trackingNumber` (both already captured, `orderActions.ts:382-392`)
- `handedToCourierAt` timestamp, set automatically the moment status becomes `SHIPPED` (`orderService.ts:257`)
- Order number, item summary, shipping address (already available on the `Order`/`OrderItem`/`Address` rows)

**What is NOT available and would need new fields (out of scope for this audit — not recommending implementation):** a public tracking URL, an ETA, or courier-side status updates — `CourierTracking.status` is a free-text string set once by the admin, not a live feed.

---

## 6. Complete Order Lifecycle Matrix

CURRENT IMPLEMENTATION only. "—" means confirmed absent.

| Event | Customer email? | Reseller email? | Admin email? | SMS? | In-app notification? |
|---|---|---|---|---|---|
| **ORDER PLACED** | NO | NO | NO | NO | YES — customer/buyer only. `orderService.ts:183-189` (type `ORDER_APPROVED`, title "Order Placed"), fire-and-forget, always on `userId` (the buyer — the reseller for Type A orders, per §3.3) |
| **ORDER APPROVED / PROCESSING** (`HOLD_APPLIED`→`PROCESSING`) | NO | NO | NO | NO | NO — `orderService.ts:402-418`'s notification block only branches on `SHIPPED`/`DELIVERED`; no case for `PROCESSING`/`HOLD_APPLIED` |
| **ORDER SHIPPED** | NO | NO | NO | NO | YES — buyer. `orderService.ts:402-409` (type `ORDER_SHIPPED`), fire-and-forget |
| **ORDER DELIVERED** | NO | NO (unless profit-reversal case, n/a for a normal delivery) | NO | NO | YES, and **double-fired** — see §10. `orderService.ts:410-417` directly, **plus** `eventBus.publish("ORDER_DELIVERED", ...)` (`admin/orderActions.ts:184-185`) which triggers a *second*, independent `NotificationService` subscriber (`NotificationService.ts:34-45`) |
| **ORDER CLOSED** (via `settleOrder`) | NO | NO | NO | NO | NO — `OrderService.settleOrder` (`orderService.ts:426-477`) contains no notification call of any kind |
| **ORDER CANCELLED** | NO | NO | NO | NO | NO — `eventBus.publish("ORDER_CANCELLED", ...)` is called (`admin/orderActions.ts:187`) but `NotificationService.initEventListeners()` has no subscriber for it (`NotificationService.ts:17-59` only subscribes to `ORDER_PLACED`, `ORDER_DELIVERED`, `WITHDRAWAL_COMPLETED`) — the event is published into a void |
| **ORDER RETURNED** | NO | Partial — reseller gets a notification, but about *profit reversal*, not the return itself: `orderService.ts:376-390` (type `ORDER_UPDATE`, "Reseller profit reversed"), only if `profitReversalOutcome.status === "reversed"` and `existing.resellerId` is set | NO | NO | NO customer notification of any kind |
| **ORDER REFUNDED** | NO | Same as RETURNED — profit-reversal notification only, same conditions | NO | NO | NO customer notification of any kind |

**Reading this table:** the only two order events a customer is ever informed about *in any channel* are placement and shipping/delivery, and only via an in-app notification bell they must think to check — never email, never SMS.

---

## 7. Recipient Mapping (Current State)

| Order type | `Order.userId` resolves to | Real customer identity exists as a `User`? | Customer can theoretically receive email today? |
|---|---|---|---|
| Storefront, logged-in | The buyer | Yes | Only if they have a real (non-sentinel) email — and even then, nothing is ever sent |
| Storefront, guest | Shared `guest@bitoron.bd` account | No — one shared account for all guests | No — and must never be, per §3.2 |
| Reseller-submitted | **The reseller** | No — customer is name+phone on `Address` only | **No — structurally impossible without a data-model change** |
| Admin-created | The customer (new or matched-by-phone) | Yes | Only if admin supplied a real email AND it was a new user (§3.4) |

---

## 8. Reseller vs. Customer Distinction

Restating §3.3/§7 directly against your question: **Bitoron's own data model already does not treat reseller and customer as the same person** — `Reseller` and `User` are related but distinct (`schema.prisma:764-813`, `Reseller.userId` FK to `User`), and order attribution (`Order.resellerId`) is separate from the buyer (`Order.userId`). But the *reseller-submitted order flow specifically collapses the two* by using the reseller's own `User.id` as `Order.userId` (§3.3) — that's a shortcut in the order-creation code, not a schema constraint.

**RECOMMENDATION — who should receive what, in both scenarios:**

**A. Reseller-submitted orders:** the *reseller* should be the one who can see/manage the order (already true — reseller dashboard). Any customer-facing email (placed/shipped/delivered) can only be built once the reseller-order flow captures a real customer identity — either an email field added to `CreateResellerOrderInput` (opt-in, since many of these customers are phone-only Facebook/WhatsApp buyers with no email) or a decision that Type A orders simply never get customer email and instead rely on the reseller relaying updates personally (which is arguably the existing informal model, given resellers already have an order-notes conversation thread with admin — `orderNoteActions.ts`). This is a product decision, not just an engineering one — flagging it rather than presuming an answer.

**B. Retail/customer orders attributed to a reseller** (storefront checkout + `resellerCode`, `checkoutActions.ts:246-263`): the customer is a real buyer and should get the customer-facing lifecycle emails (§7 recommendation table below) exactly as any other storefront order. The reseller should **separately** be notified of their own commission events (profit accrued, profit reversed) — which already exists in code (`orderService.ts:376-390` for reversal; profit accrual on delivery has no notification today, only an audit log entry, `orderService.ts:290-322`). **The reseller must never be CC'd or substituted onto the customer's order emails** — they're a financial stakeholder in the sale, not the recipient of "your order shipped."

---

## 9. Financial/Order Safety

CURRENT IMPLEMENTATION: no order email exists yet, so there is no current violation to report. But the codebase's *existing* email-adjacent discipline is worth documenting precisely, since it's exactly the pattern any new order email must follow:

- `sendEmail()` itself never throws (`service.ts:28-51`) — a transport failure becomes `{success:false}`, not an exception.
- Every current caller either wraps the call in its own `try/catch` that only logs (`betterAuth.ts:34-55,64-82,116-138`) or calls it **after** the relevant database transaction has already committed: `verifyOrderDepositProofAction`'s email (`orderActions.ts:497-506`) fires only after the `prisma.$transaction` at `orderActions.ts:451-474` has returned and the audit log has been written (`orderActions.ts:476-482`) — the deposit-verification outcome itself can never be rolled back or blocked by the email step.
- Every `NotificationService.sendNotification` call inside `OrderService` is fire-and-forget — none of the four call sites (`orderService.ts:183,382,403,411`) is `await`ed, so even a slow or failing notification write cannot delay or fail order placement, status transitions, or the wallet/profit logic that runs in the same function.

**RECOMMENDATION:** any new order-confirmation/shipped/delivered/cancelled email must follow this exact same shape — triggered after commit, never inside a `prisma.$transaction`, wrapped so a failure can only ever produce a console log + `EmailLog` "FAILED" row, never an exception that reaches the order/payment/wallet code path. Given `sendEmail()`'s existing contract already guarantees this at the function level, the risk is entirely about *where* a future call site chooses to put the call — inside vs. outside the transaction, awaited-and-unguarded vs. fire-and-forget. The event-subscriber approach in §4 removes this risk by construction, since `eventBus.publish()` is already called after commit in every existing case (`checkoutActions.ts:265`, `admin/orderActions.ts:184-187`) and its own handler-error catch (`eventBus.ts:78-84`) prevents one failing subscriber from affecting others or the publisher.

---

## 10. Duplicate Protection — Can the Same Event Fire Twice Today?

**Yes, and there is live, precise evidence of it already happening for in-app notifications** — this is the single most important finding for designing email idempotency, because it shows the exact failure mode already exists in the codebase, just in a channel where the cost of a duplicate is low (an extra bell icon) rather than high (an extra email).

### 10.1 Confirmed duplicate: DELIVERED fires twice
`updateOrderStatusAction` (`admin/orderActions.ts:168-194`):
1. Calls `OrderService.updateOrderStatus(...)` (`orderActions.ts:174`), which — for `newStatus === "DELIVERED"` — directly calls `NotificationService.sendNotification({... type: "ORDER_DELIVERED" ...})` (`orderService.ts:410-417`).
2. Then, separately, calls `eventBus.publish("ORDER_DELIVERED", { orderId: input.orderId }, admin.id)` (`orderActions.ts:184-185`), which triggers `NotificationService`'s **own, independent** `ORDER_DELIVERED` subscriber (`NotificationService.ts:34-45`), which calls `sendNotification` **again**.

Two calls, two different code paths, unaware of each other, same event, same recipient (`updated.userId` vs. the event's `actorId` — both resolve to the same buyer in the normal case). Result: **two "Order Delivered" `Notification` rows for one delivery.**

### 10.2 Confirmed duplicate-risk: re-saving the same status
`OrderService.updateOrderStatus` (`orderService.ts:197-421`)'s guard is:
```
if (currentStatus !== newStatus && !allowed.includes(newStatus)) throw ...
```
(`orderService.ts:211-215`) — when `newStatus === currentStatus`, this condition is `false` (first clause fails), so **no error is thrown**, and the function proceeds: it re-writes the order, creates **another** `OrderTimeline` row (`orderService.ts:261-270`), and — for `SHIPPED`/`DELIVERED` — re-fires the notification block (`orderService.ts:402-418`), since that block only checks `newStatus === "SHIPPED"`/`"DELIVERED"`, not whether this is a genuine transition.

`updateAdminOrderDetailsAction` happens to guard against this for its own callers (`if (input.status && input.status !== existing.status)`, `orderActions.ts:364`), but the plain `updateOrderStatusAction` (`orderActions.ts:168-194`) — callable directly, e.g. by a double form-submit or two admin browser tabs — has **no such guard**. Calling it twice with the same `newStatus` will duplicate the timeline entry and, on `SHIPPED`/`DELIVERED`, the notification.

### 10.3 What genuinely is idempotency-protected today (the pattern to copy)
The **wallet/financial side** of the exact same function is properly guarded, in contrast:
- Reseller profit accrual checks for an existing ledger entry before writing (`walletRepository.findLedgerEntryByOrderAndType`, `orderService.ts:298-304`) before appending (`orderService.ts:305-320`).
- The DB itself enforces `@@unique([orderId, type])` on `WalletTransaction` (`schema.prisma:875`) — a hard constraint, not just an application-level check.
- The deposit-proof verification action uses a conditional `updateMany` (`WHERE id AND depositProofStatus = 'SUBMITTED'`, `orderActions.ts:457-465`) so a concurrent duplicate call affects zero rows the second time (`orderActions.ts:467-471`).

**This contrast is the core recommendation for §10:** the financial/wallet code already solved this problem correctly (existence-check + DB unique constraint + conditional claim). The notification code did not, and currently double-fires. Email must be built on the wallet-ledger pattern, not the notification pattern.

### 10.4 Idempotency strategy — RECOMMENDATION

1. **Existence check before send**, mirroring `walletRepository.findLedgerEntryByOrderAndType`: before sending an order email for `(orderId, eventType)`, query `EmailLog` for an existing `SENT` row with matching `relatedType: "Order"`, `relatedId: orderId`, and `template` (e.g. `"order-shipped"`). `EmailLog` already has every field needed for this (`schema.prisma:1018-1034`) — no new table required.
2. **Guard the transition itself, not just the send**, in `OrderService.updateOrderStatus`: add the same `currentStatus !== newStatus` check the `HOLD_APPLIED`/timeline logic implicitly assumes, so a same-status re-save is a genuine no-op (skips the `OrderTimeline` write and any notification/email), not just tolerated. This fixes §10.1/§10.2 at the root, for notifications and any future email alike.
3. **Server retries / webhook retries:** no webhook/payment-gateway callback exists yet (confirmed, §5), so this is forward-looking only. When one is added, the same `idempotencyKey` pattern `checkoutActions.ts:75-83,286-295` already uses for order *creation* (checking `Order.idempotencyKey` before creating a duplicate) should extend to whatever triggers a status-driven email — a retried webhook delivering the same "shipped" event twice must resolve to the same existence check in (1), not a second send.
4. Do **not** rely on "the order status changed" as the sole trigger signal for email, since (10.2) shows that signal can fire without a genuine transition — always gate on the `EmailLog`/idempotency check in addition.

---

## 11. Missing Emails (Summary)

Every one of these is currently **absent** (CURRENT IMPLEMENTATION = none exist):

| Missing email | Evidence of absence |
|---|---|
| Order received/confirmed | No template, no call site — traced fully in §4 |
| Order processing/approved | No template, no call site |
| Order shipped | No template; only an in-app notification (`orderService.ts:402-409`) |
| Order delivered | No template; only an in-app notification, and it double-fires (§10.1) |
| Order cancelled | No template; the one signal that exists (`eventBus.publish("ORDER_CANCELLED")`, `orderActions.ts:187`) has no subscriber at all |
| Order returned | No template; only a reseller-facing profit-reversal notification, not a customer-facing return notice |
| Order refunded | Same as returned |
| Order closed/settled | No template, no notification of any kind (`orderService.ts:426-477`) |

---

## 12. Recommended Customer Email Architecture

RECOMMENDATION throughout this section — none of this exists today.

| # | Event | Subject | Recipient | Sender | Reply-To | Essential info | Automatic? | Dedup required? |
|---|---|---|---|---|---|---|---|---|
| 1 | Order received | "We've received your order #{orderNumber}" | Buyer (`Order.userId`'s email, if real — see gating below) | `noreply@bitoron.bd` (`"system"`) | `info@bitoron.bd` (new capability, §2) | Order #, items, subtotal/shipping/total, shipping address, estimated next step | Yes, on `ORDER_PLACED` | Yes — one send per `orderId` ever |
| 2 | Order confirmed/processing | "Your order #{orderNumber} is being processed" | Buyer | `noreply@` | `info@` | Order #, what "processing" means, expected timeframe | Yes, on entering `PROCESSING` | Yes — see §10.4(2), must not fire on re-save |
| 3 | Order shipped | "Your order #{orderNumber} has shipped" | Buyer | `noreply@` | `info@` | Order #, courier name + tracking number (`CourierTracking`, §5), items, shipping address | Yes, on entering `SHIPPED` | Yes |
| 4 | Order delivered | "Your order #{orderNumber} has been delivered" | Buyer | `noreply@` | `info@` | Order #, delivery confirmation, review/reorder prompt | Yes, on entering `DELIVERED` | Yes — this is the event with a *proven* live duplicate bug (§10.1); must be fixed before this email ships |
| 5 | Order cancelled | "Your order #{orderNumber} has been cancelled" | Buyer | `noreply@` | `info@` | Order #, reason if available, refund/deposit-release info if applicable | Yes, on entering `CANCELLED` | Yes |
| 6 | Order returned/refunded | "Your order #{orderNumber} — return/refund update" | Buyer | `noreply@` | `info@` | Order #, what's being refunded/returned, amount if applicable, timeframe | Yes, on entering `RETURNED`/`REFUNDED` | Yes |

**Gating condition applied to every row above** (not optional, drawn directly from §3):
- Skip silently (never send, never error) when `isPhoneEmail(recipient.email)` is true — matches every existing call site's behavior.
- Skip silently when the recipient's `User.email === "guest@bitoron.bd"` (§3.2) — this exclusion does **not** exist anywhere in the codebase today and must be added explicitly; `isPhoneEmail()` alone will not catch it.
- For reseller-submitted orders (Type A, §3.3, §8): no send is possible at all under the current data model — this isn't a gating condition, it's an absence of a recipient.

---

## 13. Failure-Handling Strategy

RECOMMENDATION, built directly on the existing, already-correct `sendEmail()` contract (§2, §9) — no change to that contract is needed, only to how new call sites use it:

- New order-email triggers must sit **after** the relevant `prisma.$transaction` commits (matching `orderActions.ts:497` vs. `orderActions.ts:451-474`), never inside one.
- Prefer the event-subscriber shape (§4 option 1) over a direct call inside the order action — it structurally guarantees "after commit" and isolates a failing send from the publisher (`eventBus.ts:78-84` already catches per-handler errors).
- Every send must still go through `sendEmail()`, not a new bypass — so `EmailLog` remains the single source of truth for what was attempted, and the never-throws contract (§2) is inherited automatically.
- No email step may ever be `await`ed in a way that its rejection could propagate into order/payment/wallet code — mirror the existing fire-and-forget `NotificationService.sendNotification` calls (`orderService.ts:183,382,403,411`), or explicitly swallow with `try/catch` if awaited for sequencing reasons (matching `betterAuth.ts:34-55`'s pattern).

---

## 14. Implementation Roadmap (Recommendation Only — Not Scoped for Build)

This is a suggested ordering, not an approved plan — flagging for your review before any implementation phase is scoped:

1. **Fix the proven duplicate-notification bug** (§10.1, §10.2) in `OrderService.updateOrderStatus` — this is a pre-existing correctness bug independent of email, and building email on top of the current double-fire behavior would ship the same bug twice.
2. **Add `EmailLog`-based existence check** as a reusable helper (§10.4(1)) — no schema change, since every field needed already exists on `EmailLog`.
3. **Add `Reply-To` support to `sendEmail()`/`SendEmailInput`** (§2) — small, isolated change, needed before any customer-facing template ships.
4. **Build the six templates** in §12, following the existing `layout.ts`/`escapeHtml()` pattern.
5. **Wire the `ORDER_PLACED` subscriber** for "order received" (§4) — the single highest-value email, since it's the one every customer expects and none currently get.
6. **Wire `PROCESSING`/`SHIPPED`/`DELIVERED`/`CANCELLED`/`RETURNED`/`REFUNDED`** subscribers, each gated per §12/§13.
7. **Decide and implement the Type A (reseller-submitted order) customer-identity question** (§8) — this is a product decision blocking any customer email on reseller-submitted orders, separate from the technical build above.
8. Only after 1–7: consider courier-integration-driven shipping updates (§5) — explicitly out of scope for this audit and not recommended as part of the same phase.

---

*End of audit. No code was written, no schema was touched, nothing was committed. Waiting for approval before any implementation work is scoped.*
