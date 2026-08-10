# Bitoron.bd — Phase 3A: Operational Timeline Visibility — Implementation Plan

**Type:** Planning document only. No code, schema, or migrations were touched; nothing was committed.
**Codebase:** commit `4f9a794`.
**Basis:** `Bitoron_Phase3A_Timestamp_Operational_Audit.md`. Two findings from that audit are **corrected** below with more precise evidence gathered for this plan (§0) — everything else in it still holds.

---

## 0. Corrections to the Prior Audit

Two things turned out to be more specific than the audit stated, discovered while tracing exact write paths for this plan:

1. **`CommissionRecord` is not "underused" — it is entirely unwritten.** A repo-wide search for any `commissionRecord.create`/`.update` call returns zero hits. The real reseller-profit-clearance mechanism runs entirely on `WalletTransaction` rows (`type: "reseller_profit"`, `status: PENDING → COMPLETED`), gated by a global `SystemSetting` (clearance days), computed on the fly in `ResellerEarningsService.releaseMaturedProfit` (`ResellerEarningsService.ts:34-46`: `cutoff = now - clearanceDays`, `WHERE createdAt <= cutoff`). `CommissionRecord.holdUntil`/`releasedAt` are real schema columns that no code path has ever populated. **This plan does not reference `CommissionRecord` again** — "commission clearance" (your item 4) is delivered from `WalletTransaction.createdAt` + the existing clearance-days setting, both already present, no new data needed.
2. **Profit release has no timestamp of its own in the ledger.** `WalletTransaction` has **no `updatedAt` column** (`schema.prisma:857-878`) — releasing a pending profit entry mutates the same row's `status` in place (`ResellerEarningsService.ts:53-55`, `walletRepository.transitionProfitEntryStatus`), so there is no "released at" value stored on the transaction itself. The *only* place the release event's timestamp exists is the `AuditLog` row written immediately after (`ResellerEarningsService.ts:57-63`, `action: "RESELLER_PROFIT_RELEASED"`, `targetType: "WalletTransaction"`, `targetId: entry.id`). **This is a direct, useful link to Goal 5** — the audit-log viewer this plan builds is also the source of truth for "when was this profit released," not a separate feature.

---

## 1. Goal-by-Goal Plan

### Goal 1 — Replace static order timeline UI with real `OrderTimeline` data

**CURRENT STATE:** `OrderDetailModal.tsx:240-266` renders `orderTimeline(order.status)` — a pure function (`orderLifecycle.ts:116-144`) that computes step position from the order's *current* status only, no database read, no dates. The actual per-transition data (`OrderTimeline` rows: `status`, `financialStatus`, `title`, `description`, `createdBy`, `createdAt` — `schema.prisma:656-669`) is written correctly on every order creation and status change (`PrismaOrderRepository.ts:171-179`, `orderService.ts:261-270`, `reseller/orderActions.ts:336-345`) but `OrderService.getOrderTimeline()` (`orderService.ts:517-535`) has zero callers.

**Server action impact — new:**
- New `getOrderTimelineAction(orderId)` in `src/app/actions/orders/orderTimelineActions.ts` (new file, sibling to the existing `orderNoteActions.ts`, reusing its exact ownership-scoping pattern: admin sees any order, a reseller only their own — `orderNoteActions.ts:21-37`'s `resolveOrderNoteAccess` can be extracted into a shared helper both files import, rather than duplicated — see §1 file list).
- Query: `prisma.orderTimeline.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } })` — identical shape to the already-written, already-correct `OrderService.getOrderTimeline` (`orderService.ts:517-535`); this new action supersedes it as the real entry point (the old method can stay as-is or be left as dead code — no functional harm either way, flagged as a minor cleanup opportunity, not required).
- **Actor + role resolution (needed for Goal 2 too):** `OrderTimeline.createdBy` is a bare `User.id` string, not an FK relation (`schema.prisma:663`). Resolve display name + role via a single batch lookup — collect the distinct `createdBy` ids from the fetched rows, then one `prisma.user.findMany({ where: { id: { in: ids } }, include: { roles: { include: { role: true } } } })`, joined in memory. No schema change (no FK needed) — a loose `createdBy` string is enough to look up by id.
- **Permissions:** same as `getOrderNoteThreadAction` today — `requireRole(["ADMIN","SUPER_ADMIN","RESELLER"])`, ownership-checked for RESELLER callers. **Note:** per the Phase 2C-B hierarchy, MANAGER already has read access to orders (`getAdminOrdersAction`, `orderActions.ts:102`) — extend this new action's guard to admit MANAGER too, consistent with that existing read-tier decision (MANAGER "manage RESELLER/CUSTOMER operationally, process orders" already implies order-history visibility). This is additive, not a new restriction.

**UI impact:**
- New `OrderTimelineView` component (`src/components/orders/OrderTimelineView.tsx`, new — shared, not admin-only, so the reseller side can reuse it) rendering a vertical list: status badge, `title`, `description`, actor name + role badge, `formatDateTime()` (Goal 6).
- `OrderDetailModal.tsx`: replace the `orderTimeline(order.status)` block (`240-266`) with `<OrderTimelineView orderId={order.id} />`, fetched client-side on modal open (matching the existing lazy-fetch pattern `ResellerDashboardClient.tsx`'s thread modal already uses, `openThread`, lines 181-196) — not passed down from the list query, since the list (`getAdminOrdersAction`) shouldn't eagerly fetch full timelines for every row.
- Keep the old five-step position indicator or drop it — **recommendation: keep it, above the new timeline**, as a quick "where are we now" glance; the two are complementary (position vs. history), not redundant.
- Reseller side: no existing timeline UI to replace (none exists today per the audit) — add `<OrderTimelineView orderId={o.id} />` inside the existing order-thread modal in `ResellerDashboardClient.tsx` (the same modal that already hosts the note thread, `openThread`/`threadOrderId` state, lines ~76-89, ~181-196), as a second section above or below the messages.

---

### Goal 2 — Order history with event, timestamp, actor, role

Covered by Goal 1's design — `OrderTimelineView` already renders all four fields per row (`title`/`description` = event, `createdAt` via `formatDateTime()` = timestamp, resolved user name = actor, resolved highest role via `rbac.ts`'s `highestRoleOf` = role). No separate work item.

---

### Goal 3 — Improve `OrderNote`/order-conversation display

**CURRENT STATE:** Two divergent renderings of the same data (`OrderNote`, `schema.prisma:676-688`):
- Reseller side (`getOrderNoteThreadAction`, `orderNoteActions.ts:44-67`): structured `OrderNoteEntry[]` with `createdAt`, rendered per-message (`ResellerDashboardClient.tsx:815`) showing `authorRole` ("You"/"Admin") and date — **no actual sender name**, and date-only.
- Admin side (`mapPrismaOrderToAdminOrder`, `orderActions.ts:36-40,69`): notes flattened into one joined text string with date baked in as plain text — not structured, not a real thread UI, rendered as a single opaque `Field` (`OrderDetailModal.tsx:233-236`).

**Server action impact:**
- Extend `OrderNoteEntry` (`orderNoteActions.ts:7-13`) with `createdByName: string | null` — resolved the same way as Goal 1's timeline actor (batch `User` lookup on `createdBy`, no schema change). `authorRole` (`ADMIN`/`RESELLER`) already exists and is preserved exactly as-is — this is additive, not a replacement of the existing role field.
- **Delete the flattening in `mapPrismaOrderToAdminOrder`** (`orderActions.ts:36-40`, the `noteLines`/`notes: noteLines.join("\n")` logic at line 69) — remove `notes: string` from `AdminOrder` (`store/types.ts:238`) in favor of the admin UI calling the *same* `getOrderNoteThreadAction`/`addOrderNoteAction` the reseller side already uses. This is the one place this plan removes code rather than only adding it — the flattening exists solely because the admin UI never had a real thread component; once it does, the flattening is dead weight. `getOrderNoteThreadAction`'s access check (`orderNoteActions.ts:21-28`) already admits admin callers for *any* order, so no permission change is needed for the admin side to start calling it directly.
- **Permissions:** unchanged (`requireRole(["ADMIN","SUPER_ADMIN","RESELLER"])`, `orderNoteActions.ts:22`) — recommend extending to `MANAGER` for read (`getOrderNoteThreadAction`) for the same reason as Goal 1, but **not** for write (`addOrderNoteAction`) unless you want MANAGER actively participating in the admin↔reseller conversation — flagged as an open question, not decided here (default: read-only for MANAGER, matching the Phase 2C-B pattern of MANAGER getting visibility before write authority).

**UI impact:**
- New shared `OrderNoteThread` component (`src/components/orders/OrderNoteThread.tsx`, new) — extracted from `ResellerDashboardClient.tsx`'s existing inline thread-modal JSX (lines ~780-830-ish), parameterized so both the reseller dashboard and the admin `OrderDetailModal` render the identical component instead of two divergent implementations.
- Show `createdByName` next to the existing role badge ("Admin — Rahim" / "Reseller — You"), not replacing it — **role visibility is explicitly preserved**, per your constraint.
- Timestamps switch to `formatDateTime()` (Goal 6) instead of `formatDate()` — same-day messages become orderable by eye, not just by list position.

---

### Goal 4 — Display existing timestamps: reseller approval, profit release, withdrawal lifecycle, commission clearance

All four are additive UI/DTO changes against data that already exists — **zero new columns**, confirming the audit's finding that this is a display gap, not a data gap.

**4a. Reseller approval (`Reseller.approvedAt`, `schema.prisma:786`)**
- Server: `getAdminResellersAction` (`resellerAdminActions.ts`) already runs `prisma.reseller.findMany({ include: {...} })` without a restrictive `select`, so `approvedAt` is already present on the raw Prisma row — it's simply never copied into the `AdminResellerListItem` DTO (`resellerAdminActions.ts:38-68`, no `approvedAt` field). Add one field to the interface and one line to the mapping.
- UI: add an "Approved" column (or a detail-view line) to `ResellersManager.tsx`, using `formatDateTime()`; render "—" when `null` (pending/rejected resellers).

**4b. Profit release**
- Per §0(2), this is **not** stored on the ledger row — it lives only in `AuditLog` (`action: "RESELLER_PROFIT_RELEASED"`). Delivered by Goal 5's audit-log viewer, filterable by `targetType: "WalletTransaction"` / the specific `orderId` — **no separate feature**, just ensure Goal 5's filter set covers this action type (it will, by construction, since the viewer filters on the existing `action`/`entityType`/`entityId` columns already indexed for this — `schema.prisma:988-991`).
- Optional, smaller addition: on the reseller dashboard, next to `pendingProfit` (already shown, `WalletsManager.tsx:99,226` / reseller-side equivalent), show the *earliest* pending entry's expected clearance date — computed as `oldestPendingWalletTransaction.createdAt + clearanceDays`, both already fetchable (`ResellerEarningsService.ts:34-46`'s own cutoff-date logic, reusable read-side). This answers "when will my pending profit clear" without waiting for release to already have happened.

**4c. Withdrawal lifecycle (`requestedAt`/`processedAt`)**
- **Admin side:** `AdminWithdrawalRow` (`financeActions.ts:41-54`) **already includes `processedAt: string | null`** in its type and mapping — confirmed by direct inspection. This is a **pure UI change**: add a "Processed" column to `WithdrawalsManager.tsx` (currently only `requestedAt` is columned, `WithdrawalsManager.tsx:138`). No server action change needed for the admin side.
- **Reseller side:** `getResellerDashboardDataAction`'s withdrawal mapping (`profileActions.ts:334-341`) does **not** currently select/return `processedAt` at all (only `id`, `amount`, `paymentMethod`, `accountNumber`, `status`, `createdAt`). Add `processedAt: w.processedAt ? w.processedAt.toISOString() : null` to the mapping and the corresponding type, then add a column in `ResellerDashboardClient.tsx`'s withdrawal table (currently only "Date" = `createdAt`, line 583).

**4d. Commission/profit clearance**
- Per §0(1), sourced from `WalletTransaction.createdAt` + the existing clearance-days `SystemSetting` — already both fetchable server-side (`getResellerProfitClearanceDays()`, used today only inside `ResellerEarningsService`). Expose the same computation read-side (a small new read helper, not a new setting) for the "clears on" display described in 4b.

---

### Goal 5 — Admin audit log viewer using existing `AuditLog` data

**CURRENT STATE:** `AuditLogService.getLogs()` (`AuditLogService.ts:76-110`) already supports filtering by `targetType`/`targetId`/`actorId`, ordered `createdAt desc`. Zero callers anywhere in the codebase — no route, no component, no server action wrapper.

**Server action impact — new:**
- New `getAuditLogAction(params?: { targetType?, targetId?, actorId?, action?, take?, cursor? })` in a new `src/app/actions/admin/auditLogActions.ts`. Wraps `AuditLogService.getLogs` (extend it with an `action` filter and pagination — `take`/cursor-based, not a schema change, just query params already supported by Prisma's `findMany`).
- Resolve `actorId` → actor name/role the same way as Goals 1 and 3 (shared helper, see §File List) so the viewer shows "Rahim (Admin) — ROLE_CHANGED — User:cus_123 — 3 Nov, 14:02" rather than raw ids.
- **Permissions:** `requireRole(["ADMIN","SUPER_ADMIN"])` — **not** MANAGER. The audit log necessarily surfaces every privileged action across the platform, including financial approvals and other admins' role changes; per the Phase 2C-B hierarchy MANAGER has no role-management or financial authority, and seeing a full cross-account activity feed is a step beyond the "operate on your own scoped resellers/customers/orders" boundary that phase established. This is a **new restriction decision**, flagged explicitly for your confirmation rather than assumed.

**UI impact:**
- New page `src/app/admin/audit-log/page.tsx` (or `/admin/settings/audit-log` if you'd rather nest it under Settings, matching the `/admin/settings/roles` precedent from Phase 2C-A) — a filterable table: actor, action, entity type/id (linking to the order/reseller/user detail view where applicable), `formatDateTime()`, details.
- Nav: add one entry to `adminNavItems` (`navigation.ts`), gated `ADMIN`/`SUPER_ADMIN`-only in `AdminSidebar.tsx`'s `NAV_ITEM_ROLES` map — same mechanism already used for the SUPER_ADMIN-only "Roles" entry (`AdminSidebar.tsx`, `NAV_ITEM_ROLES: { "/admin/settings/roles": ["SUPER_ADMIN"] }`), extended with a second entry.
- Optional (not required for this plan, flagged as a natural follow-up per the original audit's §5.4): an order-scoped mini-view (`targetType: "Order"`, `targetId: order.id`) embedded in `OrderDetailModal` alongside the new `OrderTimelineView` — `OrderTimeline` shows business-lifecycle events, `AuditLog` shows who-did-what including non-status actions (courier edits, note-visibility toggles). Not building this in the same pass keeps Goal 5 bounded to "a viewer exists" first.

---

### Goal 6 — Standardize date formatting

**CURRENT STATE:** `formatDate()` (`lib/admin/format.ts`) is date-only, used almost everywhere. The one exception, `NotificationsManager.tsx:13-17`, independently invented its own `date.toLocaleString("en-GB", { day, month, hour, minute })` — correct output, but not shared.

**Plan:**
- Add `formatDateTime(date: Date): string` to `lib/admin/format.ts`, lifting `NotificationsManager.tsx`'s exact logic (`toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })`) so there's one canonical implementation, not two. Already exported via the `@/lib/admin` barrel (`lib/admin/index.ts:9`, `export * from "./format"`) — no barrel change needed.
- `NotificationsManager.tsx` switches its local `formatWhen` to call the new shared `formatDateTime()` (removing the duplicate).
- Every new UI surface built in Goals 1-5 uses `formatDateTime()` from the start.
- **Not in scope for this pass:** a global sweep converting every existing `formatDate()` call site to `formatDateTime()`. Per the audit, `formatDate()` is correct/sufficient for genuinely date-granularity facts (order-placed day, reseller-registration day) — only *event sequences* (timeline, notes, audit log) need time-of-day precision. Recommend converting call sites opportunistically as each screen in Goals 1-5 is touched, not as a separate blanket change — keeps this plan's diff scoped to what the six goals actually require.

---

## 2. Exact File List

**New files:**
| File | Purpose |
|---|---|
| `src/app/actions/orders/orderTimelineActions.ts` | `getOrderTimelineAction` (Goal 1) |
| `src/app/actions/admin/auditLogActions.ts` | `getAuditLogAction` (Goal 5) |
| `src/components/orders/OrderTimelineView.tsx` | Shared timeline renderer (Goals 1-2), used by both admin and reseller UI |
| `src/components/orders/OrderNoteThread.tsx` | Shared note-thread renderer (Goal 3), extracted from `ResellerDashboardClient.tsx`'s existing inline JSX |
| `src/app/admin/audit-log/page.tsx` | Audit log viewer page (Goal 5) |
| `src/lib/admin/actorResolution.ts` *(or similar name)* | Shared `createdBy`-id → `{name, role}` batch resolver, used by Goals 1, 3, and 5 to avoid writing the same lookup three times |

**Modified files:**
| File | Change |
|---|---|
| `src/app/actions/orders/orderNoteActions.ts` | Add `createdByName` to `OrderNoteEntry`/`getOrderNoteThreadAction` (Goal 3); extend read-guard to admit MANAGER (open question) |
| `src/app/actions/admin/orderActions.ts` | Remove note-flattening in `mapPrismaOrderToAdminOrder` (Goal 3); extend `getAdminOrdersAction`'s pattern if MANAGER read access to the new timeline action needs mirroring here (no functional change to this file's own guards otherwise) |
| `src/app/actions/admin/resellerAdminActions.ts` | Add `approvedAt` to `AdminResellerListItem`/`getAdminResellersAction` mapping (Goal 4a) |
| `src/app/actions/reseller/profileActions.ts` | Add `processedAt` to the withdrawals mapping in `getResellerDashboardDataAction` (Goal 4c) |
| `src/lib/services/AuditLogService.ts` | Extend `getLogs()` with an `action` filter + pagination params (Goal 5) — additive, existing call shape unaffected |
| `src/lib/admin/format.ts` | Add `formatDateTime()` (Goal 6) |
| `src/lib/admin/store/types.ts` | Remove `notes: string` from `AdminOrder`, add nothing in its place (note thread is fetched separately, not embedded in the list DTO) (Goal 3) |
| `src/components/admin/orders/OrderDetailModal.tsx` | Replace static timeline with `<OrderTimelineView>`; replace the flattened `notes` `Field` with `<OrderNoteThread>` |
| `src/components/admin/resellers/ResellersManager.tsx` | Add "Approved" column (Goal 4a) |
| `src/components/admin/withdrawals/WithdrawalsManager.tsx` | Add "Processed" column (Goal 4c) |
| `src/components/admin/notifications/NotificationsManager.tsx` | Switch local `formatWhen` to shared `formatDateTime()` (Goal 6) |
| `src/app/reseller/ResellerDashboardClient.tsx` | Extract inline thread JSX into `<OrderNoteThread>`; add `<OrderTimelineView>` to the same modal; add "Processed" column to withdrawal table |
| `src/lib/admin/navigation.ts` | Add "Audit Log" nav entry (Goal 5) |
| `src/components/admin/AdminSidebar.tsx` | Gate the new nav entry `ADMIN`/`SUPER_ADMIN`-only in `NAV_ITEM_ROLES` (Goal 5) |

**Explicitly not touched:** `prisma/schema.prisma` (no migration, per constraint — every goal above is satisfied by existing columns), `financeActions.ts`'s guards, `catalogActions.ts`, `couponActions.ts`, `settingsActions.ts` — no financial or business-operation authorization logic changes anywhere in this plan.

---

## 3. Permission Requirements Summary

| Surface | Roles admitted | Change from today |
|---|---|---|
| `getOrderTimelineAction` (new) | ADMIN, SUPER_ADMIN, MANAGER, RESELLER (own orders only) | New action — MANAGER included from the start, matching existing order-read precedent |
| `getOrderNoteThreadAction` (existing, extended) | ADMIN, SUPER_ADMIN, RESELLER (own orders) — **+ MANAGER for read**, open question | Additive if approved |
| `addOrderNoteAction` (existing) | ADMIN, SUPER_ADMIN, RESELLER (own orders) | **Unchanged** — no write-access widening proposed |
| `getAuditLogAction` (new) | ADMIN, SUPER_ADMIN only | New action, deliberately excludes MANAGER — flagged for confirmation |
| `getAdminResellersAction` (existing) | ADMIN, SUPER_ADMIN, MANAGER (unchanged) | No guard change — only the DTO gains a field |
| `getResellerDashboardDataAction` (existing) | RESELLER, ADMIN, SUPER_ADMIN (unchanged) | No guard change |

**RBAC is preserved throughout:** every change in this plan is either (a) a new read-only action reusing an existing ownership/role pattern, or (b) a DTO/UI addition against an action whose guard is untouched. No write action's authorization changes, no financial guard is touched, and the one new access decision (MANAGER's read access to `getOrderTimelineAction`, and the explicit MANAGER-exclusion from the audit log) is called out rather than silently assumed.

---

## 4. UI Impact Summary

| Screen | Before | After |
|---|---|---|
| Admin order detail (`OrderDetailModal`) | Static 5-step tracker, no dates; flattened note text blob | Real timestamped `OrderTimelineView` (kept alongside the step tracker) + structured `OrderNoteThread` with sender name |
| Reseller order thread modal | Note thread only (date-only, role-only) | Note thread (now with sender name, date+time) + new `OrderTimelineView` |
| Admin resellers list | No approval date | "Approved" column |
| Admin withdrawals list | Request date only | Request + processed date |
| Reseller withdrawal history | Request date only | Request + processed date |
| Admin wallets / reseller dashboard pending-profit | Amount only | Amount + expected clearance date |
| Admin notifications | Already date+time (unique today) | Unchanged behavior, now via the shared helper |
| **New:** Admin audit log | Does not exist | Filterable table of every `AuditLog` entry, actor-resolved, date+time |

---

## 5. Testing Plan

**Static:** `npm run lint`, `npx tsc --noEmit`, `npm run build` — standing requirement, unchanged.

**Data-correctness checks:**
1. `getOrderTimelineAction` on a real multi-transition order (place → process → ship → deliver) returns all rows in chronological order with correct `title`/`description`/actor/role for each — spot-check against the same order's raw `OrderTimeline` rows.
2. Actor resolution: an order timeline entry created by an ADMIN shows that admin's name and "Admin" role; one created by a reseller placing their own order shows the reseller's name and "Reseller" role; a `null`-`createdBy` row (if any exist) renders a clear "System" fallback rather than a blank/broken name.
3. `OrderNoteThread` on the admin side shows the exact same messages, in the exact same order, that the reseller side sees for their own shared notes (`isPrivate: false`) — plus admin-only private notes the reseller correctly still never receives (regression check on the existing `isPrivate` scoping, `orderNoteActions.ts:49-50`).
4. `AdminResellerListItem.approvedAt` is `null` for a `PENDING`/`REJECTED` reseller and populated for an `ACTIVE` one that went through `toggleResellerStatusAction`.
5. Withdrawal `processedAt` is `null` while a request is `Pending`/`Processing` and populated once `approveWithdrawalAction`/`rejectWithdrawalAction` resolves it — both admin and reseller views agree on the same value for the same request.
6. Profit-clearance display: an order delivered `clearanceDays - 1` days ago shows as still pending with a future clearance date; one delivered `clearanceDays + 1` days ago and not yet released by `releaseMaturedResellerProfitAction` also still shows pending (the display is informational, not itself a trigger — confirm it never causes a premature "released" state before the actual release action runs).
7. Audit log viewer: filtering by `targetType: "WalletTransaction"` and a specific `targetId` surfaces the `RESELLER_PROFIT_RELEASED` entry for that transaction, confirming §0(2)'s sourcing decision actually works end-to-end.

**Permission-boundary checks:**
8. MANAGER can call `getOrderTimelineAction` and (if approved) `getOrderNoteThreadAction`, but cannot call `addOrderNoteAction` unless that's separately approved, and cannot reach `getAuditLogAction` or `/admin/audit-log` (redirected/rejected).
9. RESELLER can fetch the timeline/notes for their own orders, and is rejected (not just empty-result) when passing another reseller's `orderId` — regression check against the existing ownership guard shape.
10. CUSTOMER cannot reach any of the new actions (all require at minimum RESELLER/ADMIN/SUPER_ADMIN/MANAGER).

**Regression sweep:**
11. `git diff` confirms zero changes to `financeActions.ts`, `catalogActions.ts`, `couponActions.ts`, `settingsActions.ts`, and every write-side guard in `orderActions.ts`/`resellerAdminActions.ts`/`userActions.ts`/`roleActions.ts` — this plan is read/UI-only against those files.
12. Existing admin order list, reseller dashboard order table, and withdrawal tables still render correctly with the removed/changed fields (`AdminOrder.notes` removal in particular — confirm no other consumer of that field exists before removing it; a grep for `.notes` usages against `AdminOrder`-typed values should be run as the first step of implementing Goal 3, not assumed from this planning pass).

---

## 6. Open Questions — Waiting for Your Confirmation

1. **§Goal 3:** Should MANAGER get read access to `getOrderNoteThreadAction` (visibility) — and separately, should MANAGER ever get write access via `addOrderNoteAction`? Default proposed: read yes, write no.
2. **§Goal 5:** Confirm the audit log viewer should be `ADMIN`/`SUPER_ADMIN`-only, excluding MANAGER — this is a new, explicit access decision, not a carry-over from an existing guard.
3. **§Goal 5:** Nav placement — top-level `adminNavItems` entry, or nested under `/admin/settings` alongside "Roles"?
4. **§Goal 1:** Keep the existing static step-tracker alongside the new real timeline in `OrderDetailModal` (recommended), or replace it entirely?
5. **§Goal 4b:** Is the "expected clearance date" display (computed from oldest-pending-entry + clearance days) wanted in this pass, or should Goal 4 stop at "profit release is visible via the audit log" and treat the clearance-date projection as a later enhancement?

No code has been written. No migration created. Nothing committed. Waiting for approval before implementation begins.
