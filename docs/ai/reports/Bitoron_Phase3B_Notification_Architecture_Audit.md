# Bitoron.bd — Phase 3B: Notification Engine Architecture Audit

**Type:** Read-only audit. No code, schema, or migrations were touched; nothing was committed.
**Codebase:** commit `c2b40da` (post Phase 3A operational timeline visibility work).
**Method:** every current-code claim carries a `file:line` citation. I re-verified against the actual diff between the two most recent commits (`4f9a794`→`c2b40da`) that Phase 3A touched **zero** notification/email/order-service business logic — it only added read-side display (the new `getOrderTimelineAction`, structured order notes, timestamp columns). Every finding below reflects the system exactly as Phase 3A left it.

---

## Executive Summary

Bitoron has **two entirely separate, disconnected mechanisms** for "something happened to this order":

1. **`OrderTimeline`** — a real, correctly-written, now-finally-readable (as of Phase 3A) table recording every status transition with a timestamp, title, description, and actor.
2. **Notifications** — a scattered set of direct, inline `NotificationService.sendNotification()` calls embedded in `OrderService`, plus a second, independent path through `eventBus.publish()` → `NotificationService`'s own subscribers.

**These two mechanisms do not talk to each other.** An `OrderTimeline` row is written by the exact same function that also happens to fire a notification, via completely separate lines of code with no shared trigger point. `OrderTimeline` is not the source of anything today — it's a parallel, silent ledger that nothing downstream reacts to. This is precisely the gap your stated design goal ("OrderTimeline events should become the source of truth for notifications") is asking to close, and the architecture recommendation in §11 is built around exactly that inversion.

**Other headline findings, all re-confirmed against the current commit:**
- **No admin ever receives an in-app notification for anything.** The admin "Notifications" bell is real, correctly wired UI reading real `Notification` rows — but every one of the four places `NotificationService.sendNotification()` is actually called targets a customer or a reseller, never an admin user id. New order, deposit proof submitted, withdrawal requested — none of it reaches an admin's own notification feed.
- **The DELIVERED double-notification bug identified in the Phase 3A timestamp audit is still present**, unchanged, because Phase 3A never touched `orderService.ts` or `admin/orderActions.ts`.
- **No SMS capability exists anywhere** — confirmed by a fresh repo-wide search; the only trace is a stale doc-comment claiming an "SMS channel abstraction" that was never built.
- **No email is ever sent for any order event**, customer-facing or otherwise — unchanged from the Phase 3A email audit; `src/lib/email/` was untouched by every commit since.

---

## 1. Existing Notification Service — Current State

`src/lib/services/NotificationService.ts` (116 lines):
- `sendNotification(params)` (`:64-93`) — writes one `Notification` row (in-app only) for a given `userId`. No email, no SMS, despite the doc comment at `:61-62` claiming "multi-channel notification (In-App, SMS channel abstraction, Email channel abstraction)" — that comment describes aspiration, not implementation; there is no SMS or email branch in the function body.
- `initEventListeners()` (`:17-59`) — subscribes to exactly three `eventBus` event types: `ORDER_PLACED`, `ORDER_DELIVERED`, `WITHDRAWAL_COMPLETED`. Each handler only fires `if (event.actorId)` is set, and only ever targets that single actor.
- `getUserNotifications`/`markAsRead`/`markAllAsRead` (`:95-114`) — standard per-user read/write, backed by `PrismaNotificationRepository`.

**All four real dispatch call sites in the entire codebase**, confirmed by grep:
| Site | Trigger | Recipient |
|---|---|---|
| `orderService.ts:183` | `OrderService.placeOrder` (order creation) | The buyer (`userId` param — for reseller-submitted orders, per the earlier Customer Order Email audit, this is the **reseller's own account**, not a distinct end customer) |
| `orderService.ts:382` | Profit-reversal branch inside `updateOrderStatus` | The reseller (only when `profitReversalOutcome.status === "reversed"`) |
| `orderService.ts:403` | `updateOrderStatus`, `newStatus === "SHIPPED"` | The order's `userId` |
| `orderService.ts:411` | `updateOrderStatus`, `newStatus === "DELIVERED"` | The order's `userId` |

None of the four ever target an admin. **This is the complete notification surface of the platform** — nothing else calls `sendNotification` anywhere.

All four calls are fire-and-forget (no `await`) — consistent, deliberate non-blocking design (good — matches the financial-safety discipline audited in Phase 3A), but also means a failed write is silently lost with no retry.

## 2. Existing Email Service — Current State

Unchanged since the dedicated Customer Order Email Audit; re-confirmed no commit since has touched `src/lib/email/`. Summary:
- `sendEmail()` (`src/lib/email/service.ts:28-51`) never throws, always logs to `EmailLog`, supports two sender identities (`noreply@`/`info@`).
- **Zero order-lifecycle templates exist.** The only templates are auth-flow (password reset, verify email, change-email confirmation), two reseller-facing deposit-proof templates, and an admin SMTP test.
- **No `sendEmail()` call site anywhere fires on an order event.** Confirmed by the same grep used in the original email audit — still exactly five call sites, none order-related to a customer.

## 3. `OrderTimeline` Events — Current State

`schema.prisma:656-669`: `id`, `orderId`, `status`, `financialStatus`, `title`, `description`, `createdBy`, `createdAt`.

**Write sites** (unchanged since the Phase 3A timestamp audit, re-confirmed):
- `PrismaOrderRepository.ts:171-179` — one row on order creation (`title: "Order Placed"`).
- `orderService.ts:261-270` — one row on every `updateOrderStatus` call, for **every** transition (including HOLD_APPLIED, PROCESSING, CANCELLED, RETURNED, REFUNDED, CLOSED — the full state machine, not just SHIPPED/DELIVERED).
- `reseller/orderActions.ts:336-345` — one row on reseller-panel order creation.

**Read sites (new since Phase 3A):**
- `OrderService.getOrderTimeline()` (`orderService.ts:517-535`) — still has no callers itself.
- **`getOrderTimelineAction`** (`src/app/actions/orders/orderTimelineActions.ts`, added in Phase 3A) — the first real reader, used exclusively by `OrderTimelineView` for the admin/reseller detail-view UI. **This is a pure UI display query.** It does not publish events, does not call `NotificationService`, and is not subscribed to by anything. `OrderTimeline` becoming *readable* in Phase 3A did not make it *load-bearing* for notifications — that connection still does not exist anywhere in the codebase.

**Conclusion for this section:** `OrderTimeline` is the single most complete, accurate, already-correct record of "what happened and when" in the entire system (§Executive Summary) — richer than the notification triggers that run alongside it, since it fires for every transition, not just SHIPPED/DELIVERED. It is currently *decorative* from a notification-architecture standpoint.

## 4. Order Status Transitions — Current State

`VALID_ORDER_TRANSITIONS` (`orderLifecycle.ts:57-72`): `PENDING → {HOLD_APPLIED, PROCESSING, CANCELLED}`, `HOLD_APPLIED → {PROCESSING, CANCELLED}`, `PROCESSING → {SHIPPED, CANCELLED}`, `SHIPPED → {DELIVERED, RETURNED, CANCELLED}`, `DELIVERED → {CLOSED, RETURNED, REFUNDED}`, `RETURNED → {CLOSED, REFUNDED}`, `REFUNDED → {CLOSED}`.

Every transition writes an `OrderTimeline` row (§3). Only two transitions (`SHIPPED`, `DELIVERED`) trigger a notification (§1) — `PROCESSING`, `HOLD_APPLIED`, `CANCELLED`, `RETURNED`, `REFUNDED`, `CLOSED` produce **zero** notification of any kind to the customer, despite five of those seven being customer-meaningful events (a cancelled or returned order is exactly the kind of thing a customer needs to be told about).

`admin/orderActions.ts:184-187` additionally calls `eventBus.publish("ORDER_DELIVERED", ...)` and `eventBus.publish("ORDER_CANCELLED", ...)` on top of `OrderService.updateOrderStatus`'s own direct notification call. `ORDER_CANCELLED` has no subscriber at all (§7). `ORDER_DELIVERED` has one — and it's the source of the duplicate bug in §7.

## 5. Reseller Notifications — Current State

- Order placed by/attributed to them: yes, via `orderService.ts:183` (only when `event.actorId`/`userId` resolves to the reseller — true for reseller-panel orders where `Order.userId` literally *is* the reseller, per §1's table; **not** true for a storefront order merely *attributed* to a reseller via referral code, since that order's `userId` is the real customer, not the reseller).
- Order shipped/delivered on their own orders: yes, same mechanism, same caveat.
- Profit reversed: yes, `orderService.ts:376-390`, type `ORDER_UPDATE`, only on the reversal branch.
- **Profit accrued** (the positive, common case — a delivered order crediting pending profit): **no notification at all.** `orderService.ts:290-322`'s accrual logic writes a `WalletTransaction` and nothing else — no `Notification`, no email. A reseller only learns they earned something by checking their dashboard.
- **Profit released** (clearance window elapsed, `ResellerEarningsService.releaseMaturedProfit`): **no notification at all.** Only an `AuditLog` entry (per the Phase 3A timestamp audit's §0 correction) — nothing user-facing.
- **Deposit proof verified/rejected:** the *only* order-related **email** in the entire codebase (`admin/orderActions.ts:484-508`, `verifyOrderDepositProofAction`) — sent to the reseller, `sender: "system"`, skipped for phone-sentinel emails. No corresponding in-app `Notification` is written for this event — it's email-only, the sole event with that shape.
- **Reseller account suspended:** no notification of any kind (session is force-revoked, per Phase 2C-A, but the reseller isn't told why the next time they try to log in beyond the generic auth failure).

## 6. Admin Notifications — Current State

**Zero.** Confirmed precisely in this pass: `getAdminNotificationsAction` (`notificationActions.ts:16-43`) reads real `Notification` rows scoped to `where: { userId: admin.id }` — a completely generic, working per-user mechanism, not a stub. But no code path anywhere in the codebase ever calls `NotificationService.sendNotification({ userId: <an admin's id>, ... })`. Every one of the four dispatch sites (§1) targets a customer or reseller. This means:
- A new order is placed → no admin is notified.
- A reseller submits a security-deposit proof needing verification → no admin is notified (they only see it if they happen to open the orders list and notice the badge).
- A withdrawal is requested, needing approval → no admin is notified.
- Anything else operationally urgent → same gap.

The admin notification *infrastructure* (bell icon, `/admin/notifications` page, mark-read) is fully built and correctly role-gated (`notificationActions.ts:22,47,63`, includes MANAGER) — it is simply never fed.

## 7. Duplicate Notification Risks — Current State

**Re-confirmed still present, unchanged, since Phase 3A did not touch `orderService.ts` or `admin/orderActions.ts`:**

1. **DELIVERED double-fires.** `updateOrderStatusAction` (`admin/orderActions.ts:168-194`) calls `OrderService.updateOrderStatus` (which directly calls `sendNotification` for DELIVERED, `orderService.ts:410-417`), **then separately** calls `eventBus.publish("ORDER_DELIVERED", ...)` (`admin/orderActions.ts:184-185`), which triggers `NotificationService`'s **own independent** `ORDER_DELIVERED` subscriber (`NotificationService.ts:34-45`) — a second `sendNotification` call for the same event. Two `Notification` rows per delivery.
2. **Same-status re-save re-fires.** `OrderService.updateOrderStatus`'s guard (`orderService.ts:211-215`) only rejects *invalid* transitions — calling it again with `newStatus === currentStatus` is a silent no-op success, not an error, and re-executes the SHIPPED/DELIVERED notification block (`:402-418`) and creates another `OrderTimeline` row. `updateOrderStatusAction` itself has no idempotency guard against calling this twice with the same target status.
3. **`ORDER_CANCELLED` publishes into a void** (not a duplicate risk, the opposite problem — noted here because it's the same code path family): `admin/orderActions.ts:187` publishes an event `NotificationService.initEventListeners()` never subscribed to (`NotificationService.ts:17-59` only covers `ORDER_PLACED`/`ORDER_DELIVERED`/`WITHDRAWAL_COMPLETED`) — dead code, zero effect, but illustrates how uncoordinated the `eventBus`-vs-direct-call split is: one publisher, and whether anything happens depends entirely on whether someone remembered to also register a matching subscriber.

**Contrast, unchanged from the original finding:** the *financial* ledger side of this exact same function is properly idempotency-protected — `walletRepository.findLedgerEntryByOrderAndType` existence-check (`orderService.ts:298-304`) plus a hard DB `@@unique([orderId, type])` constraint (`schema.prisma:875`). The notification side has no equivalent of either.

## 8. Missing Notification Events — Current State

Beyond §4/§5's specific gaps, consolidated:

| Event | Customer notified? | Reseller notified? | Admin notified? |
|---|---|---|---|
| Order placed | In-app only (buyer) | In-app only if reseller *is* the buyer (Type A orders) | No |
| Order processing/approved | No | No | No |
| Order shipped | In-app only | No (unless reseller is buyer) | No |
| Order delivered | In-app only, **double-fired** | No | No |
| Order cancelled | No | No | No |
| Order returned | No | Reversal-only, and only the profit consequence, not the return itself | No |
| Order refunded | No | Same as returned | No |
| Order closed/settled | No | No | No |
| Reseller profit accrued | n/a | **No** | No |
| Reseller profit released | n/a | **No** (email/in-app) — AuditLog only | No |
| Deposit proof needs verification | n/a | No | **No** |
| Deposit proof verified/rejected | n/a | Email only | No |
| Withdrawal requested | n/a | No | **No** |
| Withdrawal approved/paid | n/a | In-app only | No |
| Reseller account suspended | n/a | No | No |

## 9. Guest Checkout Communication — Current State

Unchanged from the Customer Order Email Audit, re-confirmed: `submitStorefrontOrderAction` (`checkoutActions.ts:100-111`) resolves every unauthenticated checkout to one **shared** system `User` row, literally `email: "guest@bitoron.bd"` (`checkoutActions.ts:102,106`). Consequences for notifications specifically (not just email):
- The `ORDER_PLACED` notification fires with `actorId = resolvedUserId` = that shared guest account's id (`checkoutActions.ts:265-274`) — a `Notification` row gets written for an account no real person can ever log into and check. It's not lost, it's just unreachable — functionally equivalent to not sending it.
- There is **no phone-based notification channel today** (no SMS, §Executive Summary) to reach the actual guest customer, whose phone number *is* collected (`shippingAddress.phone`, required) even though their email is not. This is the single clearest case for why an SMS-ready adapter (§11) matters specifically to Bitoron's business model — guest checkout is phone-only by construction, and today that phone number is captured and then never used to communicate anything.

## 10. Customer Email Availability — Current State

Restated precisely from the Customer Order Email Audit (unchanged):
- **Storefront, logged-in:** real email if the customer registered with or later added one (via the Phase-2C-era `ChangeEmailForm`); otherwise a non-deliverable `{phone}@phone.bitoron.bd` sentinel.
- **Storefront, guest:** no email collected at all in the checkout form; resolves to the shared `guest@bitoron.bd` account (§9).
- **Reseller-submitted order:** the end customer is never a `User` — only name+phone on the `Address` row. No email exists for these orders under any circumstance, by construction.
- **Admin-created order:** the only path that can capture a real customer email directly (`CreateAdminOrderInput.email`), and only when creating a brand-new `User`.

**Business-model alignment:** phone mandatory / email optional (your stated model) is *already* how the `User` schema works (`phone String @unique` required, `email String? @unique` optional, `schema.prisma:213,216`) — the schema was built phone-first from the start. The gap is entirely on the *notification delivery* side: nothing in the current architecture treats phone as a first-class delivery channel, because no SMS channel exists to deliver through it (§Executive Summary, §9).

---

## 11. DESIGN RECOMMENDATION

Everything below is a proposal — none of it exists today, and none of it was implemented as part of this audit.

### 11.1 Event-driven notification system, with `OrderTimeline` as the source of truth

**Core inversion:** stop triggering notifications *alongside* `OrderTimeline` writes from scattered call sites; trigger them *from* `OrderTimeline` writes, in one place.

Concretely: wherever `OrderTimeline.create` currently happens (`PrismaOrderRepository.ts:171-179`, `orderService.ts:261-270`, `reseller/orderActions.ts:336-345`), that write already fully describes the event (`status`, `financialStatus`, `title`, `description`, `orderId`, `createdBy`, `createdAt`) — everything a notification needs. Recommend a single new dispatch point, e.g. `NotificationService.notifyFromTimelineEntry(entry)`, called immediately after each of those three writes (same function, same transaction boundary awareness as today — outside the DB transaction, matching the existing non-blocking discipline), replacing the scattered direct `sendNotification` calls in `orderService.ts:183,403,411` and the `eventBus.publish` calls in `admin/orderActions.ts:184-187`.

This single dispatch point:
- Resolves recipient(s) from the order (buyer, and separately the attributed reseller if one exists and differs from the buyer — closing the Type A/Type B conflation flagged in the original Customer Order Email Audit's §8).
- Maps `OrderTimeline.status` → notification content via one lookup table (title/body per status), instead of the current ad-hoc `if (newStatus === "SHIPPED")` branches duplicated per caller.
- **Naturally closes §4's coverage gap** — every status this function is ever called for gets a notification decision (even if that decision is deliberately "no notification for this status"), rather than only the two statuses someone remembered to hand-code.
- **Naturally closes §7's duplicate-fire bug** — one call site instead of two independent ones per event.

The existing `eventBus` doesn't need to disappear — it's reasonable infrastructure for genuinely cross-cutting concerns (it already exists and has a sound design, `eventBus.ts:1-89`) — but order-lifecycle notifications specifically should route through the timeline-write point above, not a second, parallel `eventBus.publish` call that may or may not have a matching subscriber.

### 11.2 Email-optional handling

Every notification dispatch must resolve, per recipient, per available channel, independently:
- **In-app:** always attempted (works even with no email/phone — it's account-scoped, not contact-info-scoped).
- **Email:** attempted only if `!isPhoneEmail(email)` **and** `email !== "guest@bitoron.bd"` — the second exclusion does not exist anywhere in the codebase today (flagged as a landmine in the Customer Order Email Audit's §3.2) and must be added explicitly wherever email-sending is gated, not just inferred from the sentinel check.
- **SMS:** attempted whenever a real phone number exists and the SMS adapter (§11.3) is configured — which, given Bitoron's phone-mandatory model, is *every* customer, including every guest checkout.

No notification failure on one channel should block another — matches the existing `sendEmail()` never-throws contract (`service.ts:28-51`) and the fire-and-forget `NotificationService` calls; the same discipline extends to a future SMS call.

### 11.3 SMS-ready adapter

Design for a provider to be added later without another redesign:
- A new `SmsSender` interface (mirroring `SendEmailInput`/`SendEmailResult` in `src/lib/email/service.ts:5-20`, same shape discipline): `{ to: string; template: string; body: string; relatedType?: string; relatedId?: string }` → `{ success: boolean; error?: string }`.
- A `sendSms()` function in a new `src/lib/sms/service.ts`, structurally identical to `sendEmail()` — never throws, always logs. This means an `SmsLog` model with the same shape as the existing `EmailLog` (`schema.prisma:1018-1034`) would need a migration eventually — **not proposed for the current phase**, flagged here only as the natural schema companion once a provider is actually selected; until then, `sendSms()` can no-op with a clear "SMS provider not configured" result, matching how the system should behave *today* if this adapter is stubbed in before a provider exists.
- Recipient resolution: phone is already present on every `User` (mandatory, `schema.prisma:216`) — no new data needed to know *who* to SMS, only *how* (provider credentials, later).
- Wire this adapter into the same single dispatch point from §11.1, so SMS becomes a third channel option in one place rather than a second retrofit across scattered call sites — this is the entire reason to design the adapter now even though no provider exists yet.

### 11.4 Notification idempotency

Two layers, addressing §7's two distinct bugs:

1. **Fix the root cause — one dispatch point, once per timeline entry** (§11.1) — structurally prevents the DELIVERED double-fire, since there's no longer a second independent code path that can also decide to notify.
2. **Guard against re-dispatch on a genuine retry or a same-status re-save**, mirroring the pattern already proven correct on the financial side (§7's contrast): before dispatching, check whether a notification already exists for `(orderId, OrderTimeline entry id)` — since each `OrderTimeline` row has its own `id`, tagging the resulting `Notification.data` with `{ timelineEntryId }` and checking for an existing one with that key before creating a new row gives the same existence-check protection `walletRepository.findLedgerEntryByOrderAndType` already provides for the ledger, without needing a new unique constraint (`Notification.data` is already `Json?`, `schema.prisma:965` — no schema change to add this check, though a proper unique index would be a stronger guarantee if a future phase wants to invest in it).
3. Extend the same idempotency key concept to email/SMS dispatch (§11.2/§11.3) — before sending, check `EmailLog`/`SmsLog` for an existing `SENT` row with matching `relatedType: "Order"`, `relatedId: orderId`, `template` for this specific timeline-entry-derived event, exactly as recommended (and not yet built) in the Customer Order Email Audit's §10.4.

---

## 12. Summary Table — What Changes, What Doesn't

| Component | Current state | Recommended |
|---|---|---|
| `OrderTimeline` writes | Correct, complete, unchanged | **Unchanged** — this plan reads from it, never restructures it |
| `OrderTimeline` reads | New in Phase 3A, UI-only | Gains a second consumer: the notification dispatcher |
| Direct `sendNotification` calls in `orderService.ts` | 4 scattered call sites | Replaced by 1 dispatch point keyed off timeline writes |
| `eventBus.publish("ORDER_DELIVERED"/"ORDER_CANCELLED")` in `admin/orderActions.ts` | 2 calls, one duplicate, one dead | Removed — superseded by the timeline-keyed dispatch |
| Email | 5 non-order call sites, 0 order-related | Gains order-lifecycle templates, routed through the same dispatch point (design only — templates not built in this audit) |
| SMS | Does not exist | New adapter, same shape as email, stubbed until a provider is chosen |
| Admin notifications | Infrastructure exists, never fed | Gains real dispatches (new order, deposit proof pending, withdrawal requested) via the same single dispatch point |
| Idempotency | Ledger side: solid. Notification side: none | Timeline-entry-id-keyed existence check, same pattern as the ledger |

---

*End of audit. No code was written, no schema was touched, nothing was committed. Waiting for approval before any implementation work is scoped.*
