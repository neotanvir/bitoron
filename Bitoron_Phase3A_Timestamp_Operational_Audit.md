# Bitoron.bd — Phase 3A: Operational Timeline & Timestamp Audit

**Type:** Read-only audit. No code, schema, or migrations were touched; nothing was committed.
**Codebase:** commit `4f9a794`.
**Convention:** every current-code claim carries a `file:line` citation. **CURRENT STATE** vs. **DESIGN RECOMMENDATION** are kept strictly separate.

---

## Executive Summary

The database schema is, almost everywhere, **well-timestamped already** — `createdAt`/`updatedAt` pairs are pervasive, and several models go further with purpose-built event timestamps (`placedAt`, `handedToCourierAt`, `settledAt`, `approvedAt`, `holdUntil`, `releasedAt`, and more). The problem is not the data model. **The problem is that the one table purpose-built to be Bitoron's order history — `OrderTimeline` — is faithfully written on every order creation and status change, and then never read by anything.** `OrderService.getOrderTimeline()` (`orderService.ts:517-535`) has **zero callers anywhere in the codebase.** The UI element labeled "Order timeline" in the admin order-detail modal is not that table at all — it's a static, hardcoded five-step progress tracker with no dates on it whatsoever (`orderLifecycle.ts:116-144`, rendered at `OrderDetailModal.tsx:240-266`).

A second, smaller but real gap: almost every timestamp that *is* displayed anywhere in the app goes through `formatDate()` (`lib/admin/format.ts`), which is **date-only — no time of day.** The one exception found in the entire codebase is the admin notifications panel (`NotificationsManager.tsx:13-17`), which shows date *and* time. Everywhere else — order dates, note dates, withdrawal dates, wallet-transaction dates, reseller-registration dates — two events on the same day are indistinguishable in the UI even though the underlying timestamp has full precision.

**Bottom line on your six current-state questions:**
- Which tables have `createdAt`/`updatedAt`? Nearly all of them (§1).
- Which important events have no timestamp at all? A short, specific list (§2) — mostly around order-note read/delivery confirmation and courier hand-off granularity.
- Which timestamps exist but aren't shown? A much longer list (§3) — this is the dominant finding of this audit.
- Is there an order history timeline? **No, not a real one.** A status *position* indicator exists; a status *history with dates* does not, despite the data existing.
- Are messages timestamped? **Yes**, in the data and in one of the two places they're rendered (§4).
- Can we reconstruct the complete history of an order? **Yes, from the database** — `Order` + `OrderTimeline` + `OrderNote` + `CourierTracking` + `Payment` + `WalletTransaction`/`CommissionRecord` + `AuditLog` together already contain a complete, accurately-timestamped record. **No, not from any screen in the product today.**

---

## 1. Which Tables Already Have `createdAt`/`updatedAt`?

Confirmed by a full read of `prisma/schema.prisma` — every model, both fields unless noted:

| Model | `createdAt` | `updatedAt` | Notes |
|---|---|---|---|
| `User` | ✅ `212-223` | ✅ | plus `emailVerifiedAt` |
| `Session` | ✅ `250-260` | ✅ | plus `expiresAt` |
| `Account` | ✅ `262-277` | ✅ | plus `accessTokenExpiresAt`/`refreshTokenExpiresAt` |
| `Role` / `Permission` | ✅ `288-307` | ✅ | |
| `UserRole` | `assignedAt` only (`309-319`) | — | correct — this is a point-in-time grant record, not an editable row |
| `Brand` / `Category` / `Product` | ✅ | ✅ | Product also has `publishedAt`, `deletedAt` (`368-405`) |
| `MediaAsset` / `ProductImage` | ✅ (`ProductImage` has `createdAt` only, `435-449`) | ✅ (`MediaAsset`) | |
| `ProductVariant` / `Inventory` | ✅ | ✅ | |
| `InventoryLog` | `createdAt` only (`488-506`) | — | correct — immutable ledger entry |
| `Address` / `Cart` / `CartItem` | ✅ | ✅ | |
| **`Order`** | ✅ `611` | ✅ `612` | **plus** `placedAt` (`590`), `handedToCourierAt` (`597`), `settledAt` (`599`), `depositProofSubmittedAt`/`depositProofVerifiedAt` (`607-608`) — genuinely rich |
| `OrderItem` | ✅ | ✅ | |
| **`OrderTimeline`** | ✅ `664` | — | correct (append-only log) — **but see §Executive Summary: never read** |
| **`OrderNote`** | `createdAt` only (`676-688`) | — | correct — notes aren't edited |
| `CourierTracking` | ✅ | ✅ | |
| `SettlementRecord` | `settledAt` only (`706-720`), no separate `createdAt` | — | `settledAt` doubles as the creation time; acceptable for a record created once at settlement |
| `Payment` | ✅ | ✅ | plus `paidAt` (`731`) |
| `Coupon` | ✅ | ✅ | |
| **`Reseller`** | ✅ `801-802` | ✅ | plus `approvedAt` (`786`), `dateOfBirth`, `subscriptionPaymentDate` (`793`) — rich |
| `DepositRequest` | ✅ | ✅ | plus `submittedAt`/`processedAt` (`823-824`) |
| `Wallet` | ✅ | ✅ | |
| **`WalletTransaction`** | `createdAt` only (`857-878`) | — | correct — immutable ledger entry, the append-only source of truth |
| **`WithdrawalRequest`** | ✅ | ✅ | plus `requestedAt`/`processedAt` (`887-888`) |
| **`Withdrawal`** | ✅ | ✅ | plus `requestedAt`/`processedAt` (`908-909`) — **note: two withdrawal models coexist**, flagged in the Phase 2C architecture review as a pre-existing duplication; both are independently well-timestamped |
| `Review` / `Wishlist` | ✅ (`Wishlist` `createdAt` only) | ✅ (`Review`) | |
| **`Notification`** | `createdAt` only (`959-973`) | — | plus `readAt` (`966`) — correct shape |
| **`AuditLog`** | `createdAt` only (`975-992`) | — | correct — immutable log |
| `SystemSetting` | ✅ | ✅ | |
| `EmailLog` | `createdAt` only (`1018-1034`) | — | correct — immutable log |
| **`CommissionRecord`** | ✅ `1048` | ✅ `1049` | plus `holdUntil` / `releasedAt` / `reversedAt` (`1045-1047`) — the richest single model in the schema |

**Verdict: the schema is not the problem.** Every model that should be append-only is append-only (`createdAt`-only, correctly); every model that's mutable has `updatedAt`; the models that need *event-specific* timestamps beyond generic create/update already have them (`Order`, `Reseller`, `CommissionRecord`, both withdrawal models).

---

## 2. Which Important Events Have No Timestamp At All?

A genuinely short list — most of what looked missing turned out to already exist somewhere in §1. What's actually absent:

- **Order note read/seen state.** `OrderNote` has no equivalent of `Notification.readAt` — there's no way to know when (or whether) the counterparty actually saw a message, only when it was sent.
- **Per-courier-status-change history.** `CourierTracking` (`690-704`) stores the *current* courier status/location with its own `updatedAt`, but every update **overwrites the same row** — see `updateAdminOrderDetailsAction`, which finds the latest tracking row and updates it in place rather than appending a new one (`admin/orderActions.ts:374-395`, using `prisma.courierTracking.update` at `379-385` when a row already exists). So there is no history of *prior* courier statuses/locations, only the latest — a real gap if "in transit → out for delivery → delivered" granularity is ever wanted.
- **Delivery confirmation timestamp distinct from status change.** The order transitions to `DELIVERED` via `OrderService.updateOrderStatus` (`orderService.ts:197-421`), which timestamps the `Order.updatedAt` and creates an `OrderTimeline` row (`orderService.ts:261-270`) — but there's no dedicated `deliveredAt` field the way there is `handedToCourierAt` for shipping. Reconstructable from the `OrderTimeline` row's `createdAt`, but not as a first-class column.
- **Admin session/login timestamps.** `Session.createdAt` exists, but there's no `User.lastLoginAt` — you can tell when a session was *created*, not the user's login history over time (sessions are pruned/replaced, not accumulated as a log).

Everything else requested in your nine categories already has a timestamp somewhere in the data — the gap is almost entirely in §3, not here.

---

## 3. Which Timestamps Exist But Are Not Shown?

This is the larger and more important finding. Organized by your nine categories:

### 3.1 Orders
- `Order.createdAt`/`updatedAt` — shown (`OrderDetailModal.tsx:130,152`, both **date-only**).
- `Order.placedAt`, `handedToCourierAt`, `settledAt`, `depositProofSubmittedAt`, `depositProofVerifiedAt` — **none of these five are ever rendered anywhere.** `placedAt` in particular duplicates `createdAt` for the customer-facing "when was this order placed" question but sits unused.

### 3.2 Order status changes
- `OrderTimeline` rows carry `status`, `financialStatus`, `title`, `description`, `createdBy`, `createdAt` (`656-669`) for every transition — richer than what's shown anywhere. **Never queried by any UI-facing action** (confirmed: `OrderService.getOrderTimeline`, `orderService.ts:517-535`, has zero callers). What *is* shown — `OrderDetailModal`'s "Order timeline" (`OrderDetailModal.tsx:240-266`) — is `orderTimeline(order.status)` from `orderLifecycle.ts:116-144`, a **pure function with no database access and no timestamps**, computing only which of five fixed steps are `reached`/`current` from the order's *current* status alone.

### 3.3 Order conversations/messages (`OrderNote`)
- Two independent rendering paths, with different fidelity:
  - **Reseller dashboard** (`getOrderNoteThreadAction`, `orderNoteActions.ts:44-67`): returns structured `OrderNoteEntry[]` with real `createdAt` ISO strings; rendered per-message at `ResellerDashboardClient.tsx:815` via `formatDate(new Date(n.createdAt))` — **shown, but date-only**, so same-day messages in a back-and-forth thread show no time-of-day ordering cue beyond their position in the list.
  - **Admin order list** (`mapPrismaOrderToAdminOrder`, `orderActions.ts:36-40`): notes are **flattened into a single joined text string** (`notes: noteLines.join("\n")`, line 69) with the date baked into each line as plain text (`[${formatDate(new Date(n.createdAt))}] ...`, line 39) — timestamped, but not structured data; it's one opaque `Field` in `OrderDetailModal` (`OrderDetailModal.tsx:233-236`), not a real thread UI.

### 3.4 Reseller activities
- `Reseller.createdAt` (registration) — shown, date-only (`ResellersManager.tsx:147`).
- `Reseller.approvedAt` — **never shown anywhere**, despite being the single most operationally meaningful reseller-lifecycle date (when did this reseller actually get approved to sell). Same for `Reseller.updatedAt`.
- Store-profile edits, deposit-override changes — no dedicated timestamp beyond the row's generic `updatedAt`, and that generic value isn't surfaced either.

### 3.5 Wallet transactions
- `WalletTransaction.createdAt` — shown in the admin wallets table (`WalletsManager.tsx:283`), date-only.
- Balance-before/after (`balanceBefore`/`balanceAfter`) are stored per entry (`857-878`) but this is a value question, not a timestamp one — noted only because it's adjacent context for anyone reconstructing "what did the ledger look like at time T," which today requires reading raw rows since there's no time-indexed ledger view.

### 3.6 Profit settlement
- `CommissionRecord.holdUntil` / `releasedAt` / `reversedAt` (`1045-1047`) — the clearance-window mechanism the reseller-profit system runs on — **none of the three are shown anywhere in any admin or reseller UI.** The wallets manager shows the current `pendingProfit` *amount* (`WalletsManager.tsx:99,226`) but never *when* it clears. A reseller sees "৳X pending" with no date attached to when it becomes withdrawable.
- `SettlementRecord.settledAt` — not surfaced in any UI found.

### 3.7 Withdrawal lifecycle
- `WithdrawalRequest`/`Withdrawal` both have `requestedAt` and `processedAt`. Admin withdrawals table shows **only `requestedAt`** (`WithdrawalsManager.tsx:138`) — `processedAt` (when the payout was actually approved/paid, arguably the more important of the two once a request is resolved) is **never displayed**. Reseller dashboard's withdrawal-history table shows only `createdAt` (`ResellerDashboardClient.tsx:583`), same gap.

### 3.8 Admin actions
- Every `AuditLog` row has `createdAt` (`984`) and is written pervasively across this codebase's history (role changes, suspensions, financial actions, catalog edits, and more — confirmed extensively in prior Phase 2C audits). **Zero UI surfaces it.** `AuditLogService.getLogs()` (`AuditLogService.ts:76-110`) has no callers anywhere in the codebase — confirmed by grep. There is no `/admin/logs` route, no widget, nothing. This was already flagged in the original Phase 2C RBAC audit and remains true today.

### 3.9 Notifications
- `Notification.createdAt`/`readAt` (`959-973`) — **the one bright spot.** Shown with both date *and* time (`NotificationsManager.tsx:13-17,74`) — the only place in the entire codebase using anything other than the date-only `formatDate()` for a user-facing timestamp.

---

## 4. Direct Answers

**Is there an order history timeline?** No — not a real, timestamped one. There is a five-step *position* indicator (`orderLifecycle.ts:116-144`) that tells you which stage an order is currently at, derived purely from `Order.status` with no database read and no dates. The actual timestamped history (`OrderTimeline`) exists in the database, is correctly populated on every transition, and is completely disconnected from every screen in the product.

**Are messages timestamped?** Yes, in the data (`OrderNote.createdAt`) and in the reseller-side rendering (date-only). The admin-side rendering has the same timestamp but only as text baked into a flattened string, not as addressable, structured, per-message data.

**Can we reconstruct the complete history of an order?** From the database: yes, and it would be a strong reconstruction — `Order` (creation/placement/courier-handoff/settlement dates), `OrderTimeline` (every status transition with title/description/actor), `OrderNote` (every message with author and time), `CourierTracking` (current courier state, though only the latest — see §2), `Payment`, `WalletTransaction`/`CommissionRecord` (every financial consequence with amounts and dates), and `AuditLog` (every admin action taken against the order) together cover the entire lifecycle with real timestamps throughout. From the product's screens today: no — an admin or reseller looking at an order can see its current status, its notes (imperfectly, on the admin side), and its placement date, but cannot answer "when did this order move from PROCESSING to SHIPPED" or "when was this reseller's profit released" from any UI.

---

## 5. DESIGN RECOMMENDATION

Everything below is a proposal — none of it exists today, and none of it was implemented as part of this audit.

### 5.1 Order timeline architecture

**Core recommendation: read what's already being written.** `OrderTimeline` needs no schema change — it needs a query and a component. Proposed shape:
- A new read action, e.g. `getOrderTimelineAction(orderId)`, wrapping the already-existing (but uncalled) `OrderService.getOrderTimeline()` with the same admin/reseller ownership scoping pattern `orderNoteActions.ts:21-37` already establishes (admin sees any order; a reseller only their own).
- A new `OrderTimeline`-rendering component — a vertical list of `{title, description, status badge, exact date+time, actor}` per `OrderTimeline` row, ordered `createdAt asc` (matching `orderService.ts:519-521`'s existing query shape). This **replaces** `OrderDetailModal`'s current static step-tracker, or sits alongside it (the step-tracker is a reasonable "where are we now" glance view; the real timeline answers "how did we get here and when").
- Reuse on the reseller side too — the same component, scoped to the reseller's own orders, giving resellers the status-history visibility they currently don't have at all (§3.2).

### 5.2 Status history model

**No new model needed — `OrderTimeline` already is the status-history model.** The only structural gap worth closing:
- `CourierTracking` currently overwrites in place (§2) — if per-status courier history (not just current status) is wanted, that's a genuine design choice: either (a) stop updating in place and always `create` a new row (trivial, no migration — the model already supports multiple rows per order, `690-704`'s `@@index([orderId])` already assumes it), or (b) leave courier tracking as "current state only" and rely on `OrderTimeline`'s own entries for shipping-related transitions to provide the historical record. Recommend (a) if courier-status granularity ever matters to a customer-facing "track my order" experience; not urgent otherwise.
- Consider adding a `deliveredAt` column to `Order` for parity with `handedToCourierAt`/`settledAt` (§2) — small, optional, would need a migration; the same information is already derivable from the `OrderTimeline` row where `status = DELIVERED`, so this is a convenience, not a correctness fix.

### 5.3 Message timestamp handling

- **Structure the admin-side note rendering the same way the reseller side already is** — return `OrderNoteEntry[]` (already exists, `orderNoteActions.ts:7-13`) to the admin UI instead of the flattened string `mapPrismaOrderToAdminOrder` currently builds (§3.3), and render it as a real thread component (which could be the exact same component the reseller dashboard already uses for its thread view, `ResellerDashboardClient.tsx`'s thread modal) rather than one opaque text field.
- **Show time-of-day, not just date**, on every note (see §5.5) — same-day back-and-forth is common in an order-support conversation and is currently unorderable by eye.
- Optional, lower priority: a `readAt`-style field on `OrderNote` (§2) if "has the reseller/admin seen this message yet" becomes a real product need — not recommended as urgent, since the note thread is already synchronous/pull-based (opened on demand), not a push-notification-driven inbox.

### 5.4 Audit requirements

- **Build the audit-log viewer that was already flagged as missing in the original Phase 2C RBAC audit and is still missing.** `AuditLogService.getLogs()` (`AuditLogService.ts:76-110`) already supports filtering by `targetType`/`targetId`/`actorId` — it needs a server action wrapper (`requireRole(["ADMIN","SUPER_ADMIN"])`, matching every other admin-only read) and a page (`/admin/audit-log` or similar), rendering `{actor, action, entityType/entityId, details, createdAt}` per row, with date+time (§5.5) since audit trails are exactly the place ordering-within-a-day matters most.
- **Order-scoped audit view**: since `AuditLog.entityType`/`entityId` already lets you query "every audit entry for this specific order" (`AuditLog.ts` schema `@@index([entityType, entityId])`, `990`), this could be surfaced directly inside the order detail view as a complement to the `OrderTimeline` (§5.1) — `OrderTimeline` shows the *business* lifecycle (status changes), `AuditLog` shows *who did what* including things that aren't status changes (e.g. courier/tracking edits, note visibility toggles).
- Reseller-facing account activity (approvals, suspensions, role changes if ever applicable) already has an `AuditLog` trail from the Phase 2C-B work — same recommendation applies: a filtered view scoped to `targetType: "User"`/`targetId: reseller.userId` would give a reseller (or an admin looking at one reseller) a real activity history.

### 5.5 UI placement

- **Fix the date-only formatting problem globally, not per-screen.** Recommend a second shared formatter (e.g. `formatDateTime()`) alongside the existing `formatDate()` in `lib/admin/format.ts`, matching the pattern `NotificationsManager.tsx:13-17` already independently invented (`toLocaleString("en-GB", { day, month, hour, minute })`) — that logic should be lifted into the shared formatter so every other screen in this audit (order dates, note dates, withdrawal dates, wallet-transaction dates, reseller-approval dates) can adopt it instead of `formatDate()`, without inventing a third variant.
- **Placement per surface:**
  - Admin order detail (`OrderDetailModal`): replace/augment the static step-tracker with the real `OrderTimeline` (§5.1), each entry showing `formatDateTime()`.
  - Reseller order row / order detail: same `OrderTimeline` component, reused.
  - Admin withdrawals / reseller withdrawal history: add a `processedAt` column (currently collected, never shown, §3.7) alongside the existing `requestedAt`/`createdAt`.
  - Admin resellers list / reseller detail: surface `approvedAt` (§3.4) — arguably the single highest-value one-line addition in this whole report, given how central "when did this reseller get approved" is to admin operations and how completely absent it is today.
  - Admin wallets (`WalletsManager`): surface `CommissionRecord.holdUntil` next to the existing `pendingProfit` amount (§3.6) — "৳X pending, clears on {date}" instead of just "৳X pending."
  - New `/admin/audit-log` (or similar) per §5.4, plus an order-scoped and (optionally) reseller-scoped embedded view of the same data.

### 5.6 What this recommendation deliberately does not include

- No new tables — `OrderTimeline`, `CommissionRecord`, `AuditLog`, and both withdrawal models already carry everything needed.
- No migration is strictly required for the highest-value items (§5.1's timeline view, §5.4's audit viewer, §5.5's `approvedAt`/`processedAt`/`holdUntil` surfacing) — they're all read/UI work against existing columns.
- The only optional schema addition flagged (§5.2's `deliveredAt`) is explicitly marked convenience-only, not a correctness gap, since the same information is already derivable from `OrderTimeline`.

---

## 6. Suggested Priority Order (Not a Commitment — For Your Review)

1. Wire up `OrderTimeline` to a real UI (admin + reseller) — the single biggest gap, and the data already exists.
2. Structure the admin-side order-note thread the same way the reseller side already works, and add time-of-day to both.
3. Surface `Reseller.approvedAt`, withdrawal `processedAt`, and `CommissionRecord.holdUntil` — three small, high-value additions to existing screens.
4. Build the `/admin/audit-log` viewer.
5. Introduce the shared `formatDateTime()` helper and migrate the above onto it as they're built, rather than doing a separate global sweep.

**Waiting for your approval before any of this is scoped into an implementation plan.**
