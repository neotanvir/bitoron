# Bitoron.bd — Phase 2C-B (Final): RBAC Hierarchy Implementation Plan

**Type:** Read-only planning document — supersedes `Bitoron_Phase2C_B_RBAC_Hierarchy_Implementation_Plan.md`. No code, schema, or seed data was touched; nothing was committed.
**Codebase:** commit `d579094`.
**Convention:** **CURRENT STATE** (cited `file:line`) vs. **FINAL BUSINESS DESIGN** (your model, restated precisely) vs. **IMPLEMENTATION PLAN** (what would change, if approved). Every open judgment call is flagged explicitly rather than decided unilaterally.

---

## 0. What Changed From the Previous Plan

The previous plan (`Bitoron_Phase2C_B_RBAC_Hierarchy_Implementation_Plan.md`) modeled ADMIN as strictly subordinate to SUPER_ADMIN with **no role-management capability at all**, and MANAGER as **read-only**. This final model is different in two load-bearing ways:

1. **ADMIN gains real role-assignment capability** ("ADMIN can: Create new ADMIN... Manage MANAGER... Manage RESELLER... Manage CUSTOMER") — previously `role.assign` was SUPER_ADMIN-exclusive; it must now extend to ADMIN, with SUPER_ADMIN itself carved out as the one thing ADMIN can never touch.
2. **MANAGER gains real write access** to resellers, customers, and orders ("Manage RESELLERS... Manage CUSTOMERS... Process ORDERS... Handle order workflow") — previously MANAGER was read-only everywhere except its own notifications.

Design rule #2 in your brief — **"SUPER_ADMIN is the only protected root role"** — is the single sentence that resolves most of the ambiguity the previous plan flagged: ADMIN is not protected from other ADMINs, only SUPER_ADMIN is protected from everyone but itself.

---

## 1. Current State (Re-verified Against `d579094`)

This section restates only what's still relevant; full original citations remain valid from the prior audit and are re-confirmed here where the design changes touch them.

### 1.1 Role/Permission data model — unchanged, still sufficient
`Role` (`schema.prisma:288-297`), `Permission` (`299-307`), `UserRole` (`309-319`), `RolePermission` (`321-330`) — all already support everything this final design needs. No schema change of any kind is required by this plan.

### 1.2 `role.assign` — currently SUPER_ADMIN-exclusive
`prisma/seedRbac.ts:51`: `await grant(prisma, roles.SUPER_ADMIN.id, permissions["role.assign"].id)` — the **only** grant of this key. `changeUserRoleAction` (`roleActions.ts:77-149`) and `getRoleAssignableUsersAction` (`roleActions.ts:22-61`) both gate on `requirePermission("role.assign")` (`roleActions.ts:26,83`). Today this means **ADMIN cannot reach either function** — confirmed, this is the single biggest conflict with the final design (§2).

### 1.3 `changeUserRoleAction`'s existing guards (`roleActions.ts:77-149`)
- Self-targeting blocked unconditionally (`roleActions.ts:89-91`).
- Last-SUPER_ADMIN demotion count (`roleActions.ts:104-117`) — **does not filter by `user.status === "ACTIVE"`**, a pre-existing gap noted in the prior plan and still present.
- Session invalidation + audit log, both inside the same `$transaction` (`roleActions.ts:124-141`) — correct, reusable as-is.
- **No SUPER_ADMIN-target or SUPER_ADMIN-newRole carve-out exists** — irrelevant today only because ADMIN can't reach the function at all (§1.2); becomes load-bearing the moment ADMIN gains `role.assign`.

### 1.4 Identity-management actions — `userActions.ts`
- `setUserStatusAction` (`userActions.ts:161-215`): guard `requireRole(["ADMIN","SUPER_ADMIN"])` (`166`). No MANAGER access at all today. No target-role awareness beyond the last-active-SUPER_ADMIN count (`180-194`, this one *does* filter by active status).
- `updateAdminUserAction` (`userActions.ts:116-149`): guard `requireRole(["ADMIN","SUPER_ADMIN"])` (`120`). No MANAGER access, no target-role awareness at all.

### 1.5 Order operations — `admin/orderActions.ts`
| Function | Line (guard) | Current guard |
|---|---|---|
| `getAdminOrdersAction` | `102` | `["ADMIN","SUPER_ADMIN","MANAGER","RESELLER","CUSTOMER"]` — already MANAGER-accessible, read-only |
| `updateOrderStatusAction` | `172` | `["ADMIN","SUPER_ADMIN"]` |
| `createAdminOrderAction` | `229` | `["ADMIN","SUPER_ADMIN"]` |
| `updateAdminOrderDetailsAction` | `357` | `["ADMIN","SUPER_ADMIN"]` (wraps `updateOrderStatusAction` for status changes, `353-369`; also writes courier/tracking (`371-396`) and notes (`398-409`)) |
| `verifyOrderDepositProofAction` | `449` | `["ADMIN","SUPER_ADMIN"]` — verifies a reseller's security-deposit proof, gates whether the order can progress |

### 1.6 Reseller operations — `admin/resellerAdminActions.ts`
| Function | Line (guard) | Current guard |
|---|---|---|
| `getAdminResellersAction` | `157` | `["ADMIN","SUPER_ADMIN","MANAGER"]` — already MANAGER-accessible, read-only |
| `createAdminResellerAction` | `251` | `["ADMIN","SUPER_ADMIN"]` — creates a `User` + `Reseller` + grants the `RESELLER` role via `UserRole` |
| `updateAdminResellerAction` | `393` | `["ADMIN","SUPER_ADMIN"]` — edits store/contact/payout fields |
| `ensureResellerWalletAction` | `490` | `["ADMIN","SUPER_ADMIN"]` — creates an empty `Wallet` row (zero balances) if missing |
| `toggleResellerStatusAction` | `528` | `["ADMIN","SUPER_ADMIN"]` — approve (`PENDING→ACTIVE`)/suspend/reactivate; already invalidates the linked `User`'s sessions on suspend (`550-552`, Phase 2C-A safety fix B) |

### 1.7 Financial and business-operations guards — confirmed unchanged in this plan
Exhaustively re-confirmed via `grep -rn "requireRole(\[" src/app/actions`: `financeActions.ts` (7 guards), `settingsActions.ts` (7), `catalogActions.ts` (13, all pricing/product/category/media-content writes), `couponActions.ts` (5), `mediaActions.ts`, `inventoryActions.ts`, `dashboardActions.ts`, `reportActions.ts` — **every one is `["ADMIN","SUPER_ADMIN"]`, MANAGER absent from all of them.** This plan does not touch any of these files or functions — see §3.6.

### 1.8 UI surfaces gating role management
- `admin/settings/roles/page.tsx:23`: `requireRole(["SUPER_ADMIN"])` — the only entry point to `changeUserRoleAction`'s UI.
- `AdminSidebar.tsx`'s `NAV_ITEM_ROLES` map hides the "Roles" nav link from everyone but SUPER_ADMIN.
- `RoleManagementTable.tsx:115-119`: the per-row role `<select>` unconditionally offers all 5 `ROLE_VALUES`, including `SUPER_ADMIN`, with no awareness of the viewer's own role.

---

## 2. FINAL BUSINESS DESIGN (Restated Precisely)

| Role | Can | Cannot |
|---|---|---|
| **SUPER_ADMIN** | Create/remove ADMIN; manage all roles/permissions; system/security settings; override all business operations; full financial access; full audit access | Nothing role-restricted — the only constraint is the last-active-SUPER_ADMIN protection |
| **ADMIN** | Create new ADMIN; manage MANAGER, RESELLER, CUSTOMER (incl. role); approve/suspend/edit resellers; manage customers; full order operations; catalog/media/coupons/homepage/existing settings; **retains current financial authority (wallet ops, withdrawal approval, existing financial actions)** | Delete/demote/modify SUPER_ADMIN; grant SUPER_ADMIN to anyone |
| **MANAGER** | Manage RESELLERS and CUSTOMERS (operationally); process orders, order workflow, order communication; approve reseller applications "if current workflow supports it" | Create ADMIN or MANAGER; manage any privileged role; change roles; access RBAC management; wallet adjustment; withdrawal approval; financial settings/permissions |
| **RESELLER** | Unchanged — own sales/orders/wallet/payouts | Manage other users |
| **CUSTOMER** | Unchanged | — |

**Design rules that resolve ambiguity:**
1. ADMIN ≠ MANAGER: ADMIN = business + finance authority; MANAGER = operations only.
2. **SUPER_ADMIN is the only protected root role** — this is read as: ADMIN is *not* shielded from actions by other ADMINs; only SUPER_ADMIN is shielded from everyone except itself.
3. ADMIN can create ADMIN, but an ADMIN-created ADMIN never auto-escalates to SUPER_ADMIN; only SUPER_ADMIN can ever grant SUPER_ADMIN.
4. Role changes stay audited.
5. Session invalidation on privilege change stays.
6. Financial safety is preserved — MANAGER must never gain it, ADMIN keeps exactly what it already has.
7. No role renames.
8. No unnecessary migrations.

---

## 3. IMPLEMENTATION PLAN

### 3.1 `role.assign` — extend to ADMIN, carve out SUPER_ADMIN inside the function

**Seed change** (`prisma/seedRbac.ts`): grant `role.assign` to `ADMIN` as well as `SUPER_ADMIN` (currently only line `51` grants it, to `SUPER_ADMIN` alone). This is the mechanism that lets `getRoleAssignableUsersAction`/`changeUserRoleAction` admit ADMIN callers at all — consistent with Phase 2C-A's original design intent of using `role.assign` as the real enforcement point, not a rewrite of it.

**`changeUserRoleAction` logic change** (`roleActions.ts:77-149`), on top of the existing guards (self-target block, last-SUPER_ADMIN count, session invalidation, audit log — all unchanged):
```
if (input.newRole === "SUPER_ADMIN" && !admin.roles.includes("SUPER_ADMIN")):
    reject — "Only SUPER_ADMIN can grant SUPER_ADMIN."

if (target currently holds SUPER_ADMIN && !admin.roles.includes("SUPER_ADMIN")):
    reject — "Only SUPER_ADMIN can modify a SUPER_ADMIN's role."
```
Everything else (assigning ADMIN, MANAGER, RESELLER, or CUSTOMER to any non-SUPER_ADMIN target) is now permitted for both ADMIN and SUPER_ADMIN callers — this is exactly "ADMIN can create/manage ADMIN/MANAGER/RESELLER/CUSTOMER, cannot touch SUPER_ADMIN."

**Last-SUPER_ADMIN count fix** (still outstanding, unrelated to who can call the function): add `user: { status: "ACTIVE" }` to the count at `roleActions.ts:105-110`, matching the equivalent filter already in `userActions.ts:181-186`.

### 3.2 Identity-management actions — widen guard, add target-tier check

**`setUserStatusAction`** (`userActions.ts:161-215`) and **`updateAdminUserAction`** (`userActions.ts:116-149`):
- Guard widens from `["ADMIN","SUPER_ADMIN"]` to `["ADMIN","SUPER_ADMIN","MANAGER"]`.
- Inside, apply:
```
if (target holds SUPER_ADMIN && actor is not SUPER_ADMIN):
    reject

if (actor is MANAGER && target holds ADMIN, MANAGER, or SUPER_ADMIN):
    reject   // MANAGER may only act on RESELLER/CUSTOMER-tier targets
```
- `setUserStatusAction` additionally keeps its existing self-suspend block (`168-170`) and last-active-SUPER_ADMIN suspend guard (`180-194`) — both orthogonal to the new checks and still correct as-is.
- `updateAdminUserAction` needs one new query: it currently only fetches the bare user (`userActions.ts:122`); it now needs `include: { roles: { include: { role: true } } }` to know the target's tier before allowing the edit.

**Net effect:** ADMIN can suspend/edit anyone except a SUPER_ADMIN (matches "ADMIN cannot delete/demote/modify SUPER_ADMIN," and — per design rule #2 — is deliberately *not* blocked from acting on peer ADMINs, reversing the previous plan's peer-ADMIN protection). MANAGER can suspend/edit RESELLER/CUSTOMER accounts only, never ADMIN/MANAGER/SUPER_ADMIN — matches "manage RESELLERS/CUSTOMERS," "cannot manage privileged roles."

### 3.3 Order operations — widen three guards for MANAGER

Add `"MANAGER"` to the `requireRole([...])` array at:
- `updateOrderStatusAction` (`orderActions.ts:172`)
- `createAdminOrderAction` (`orderActions.ts:229`)
- `updateAdminOrderDetailsAction` (`orderActions.ts:357`)

**Reasoning on financial-adjacency, stated explicitly for your review:** `OrderService.updateOrderStatus` triggers wallet-ledger consequences (hold release, profit accrual) as a **deterministic, pre-configured system rule** keyed off the status transition — MANAGER is not choosing an amount or approving a payout, only advancing the order's operational state. This is treated here as "order workflow," not "financial authority." Flagging this reasoning explicitly since it's the one place order operations and money intersect.

**`verifyOrderDepositProofAction` (`orderActions.ts:449`) — recommended to stay ADMIN/SUPER_ADMIN-only, not widened to MANAGER.** It verifies whether a reseller's security-deposit proof is sufficient to let their order proceed — a financial-verification gate, closer to "financial settings/permissions" than "order workflow." Not explicitly mentioned in MANAGER's capability list either way; flagged as a judgment call, not a mandate from your brief.

### 3.4 Reseller operations — widen two of four guards for MANAGER

Add `"MANAGER"` to:
- `toggleResellerStatusAction` (`resellerAdminActions.ts:528`) — covers both "approve reseller applications" and "suspend/reactivate," since they're the same function (`PENDING→ACTIVE`/`ACTIVE→SUSPENDED`/etc.). Your brief says MANAGER can approve "if current workflow supports it" — since approval and suspension share one function with no way to split them without new code, granting MANAGER this action grants both. Flagged for your confirmation: **is MANAGER-can-suspend-a-reseller acceptable, or should only approval be exposed** (which would require splitting this into two functions — a larger, not-yet-justified change)?
- `updateAdminResellerAction` (`resellerAdminActions.ts:393`) — editing store/contact/payout-number fields; matches "manage RESELLERS."

**Recommended to stay ADMIN/SUPER_ADMIN-only:**
- `createAdminResellerAction` (`resellerAdminActions.ts:251`) — creates a new `User` + grants the `RESELLER` role via `UserRole`. Not listed under MANAGER's capabilities, and role-granting (even a fixed, non-privileged role) sits closer to "manage privileged roles"/"role management" than plain operational management. Flagged as a judgment call.
- `ensureResellerWalletAction` (`resellerAdminActions.ts:490`) — creates an empty `Wallet` row. Doesn't move money (zero balances, no ledger entry) but is wallet-adjacent by name; recommended to keep restricted out of caution given "no wallet adjustment" is an explicit MANAGER prohibition, even though this specific action provisions rather than adjusts. `toggleResellerStatusAction` already calls the equivalent logic internally when activating a reseller (`resellerAdminActions.ts:546-548`), so MANAGER doesn't need direct access to this standalone action for the approval flow to work end-to-end.

### 3.5 UI surfaces — must change if ADMIN is to actually use its new capability

Granting `role.assign` to ADMIN (§3.1) is inert unless ADMIN can reach the UI:
- `admin/settings/roles/page.tsx:23`: widen `requireRole(["SUPER_ADMIN"])` to `requireRole(["ADMIN","SUPER_ADMIN"])`.
- `AdminSidebar.tsx`'s `NAV_ITEM_ROLES` map: allow `ADMIN` to see the "Roles" nav link too.
- `RoleManagementTable.tsx`: needs to know the viewer's own role (not just `currentUserId`, which it already receives) so it can:
  - Remove `"SUPER_ADMIN"` from the `<select>` options when the viewer is an ADMIN (`RoleManagementTable.tsx:115-119` currently offers all 5 unconditionally).
  - Disable the row entirely for any user who currently holds `SUPER_ADMIN`, when the viewer is an ADMIN.
  
  This is a **UX correctness improvement, not a security requirement** — `changeUserRoleAction`'s server-side checks (§3.1) are authoritative regardless of what the UI offers; an ADMIN attempting a forbidden change through a stale/tampered client would still be rejected server-side. Recommended for this pass so the UI doesn't offer a control that always fails, but flagged as separable if you'd rather ship the server-side enforcement first and the UI polish later.

### 3.6 Explicitly unchanged — financial safety preserved

No change to `financeActions.ts`, `couponActions.ts`, `catalogActions.ts` (including all pricing/cost writes), `settingsActions.ts`, `mediaActions.ts`, `inventoryActions.ts`, `dashboardActions.ts`, `reportActions.ts`, or `ensureResellerWalletAction`/`createAdminResellerAction`/`verifyOrderDepositProofAction` per §3.3-3.4. MANAGER remains absent from every one of these guards — this is the direct, verifiable answer to "preserve current financial safety."

---

## 4. Answers to Your Eight Questions

### 1. What already works?
- The entire `Role`/`UserRole`/`Permission`/`RolePermission` data model — no schema change needed.
- `changeUserRoleAction`'s self-target block, session invalidation, and audit logging — all reusable as-is under the new rules.
- `setUserStatusAction`'s self-suspend block and (already-correct) active-status-filtered last-SUPER_ADMIN count.
- Every financial/catalog/settings guard already correctly excludes MANAGER — nothing to fix there, only to leave alone.
- `getAdminOrdersAction`/`getAdminResellersAction`/`getAdminUsersAction` already admit MANAGER for read access (Phase 2C-A) — the write-side widening in this plan is additive on top of that, not a rework.

### 2. What conflicts with this final model?
- `role.assign` being SUPER_ADMIN-exclusive (§1.2/§3.1) — directly blocks "ADMIN can create ADMIN."
- `setUserStatusAction`/`updateAdminUserAction` excluding MANAGER entirely (§1.4/§3.2) — blocks "MANAGER can manage RESELLERS/CUSTOMERS."
- `updateOrderStatusAction`/`createAdminOrderAction`/`updateAdminOrderDetailsAction` excluding MANAGER (§1.5/§3.3) — blocks "MANAGER can process orders."
- `toggleResellerStatusAction`/`updateAdminResellerAction` excluding MANAGER (§1.6/§3.4) — blocks "MANAGER can manage resellers / approve applications."
- The UI (§1.8/§3.5) hard-codes SUPER_ADMIN-only for role management — would leave ADMIN's new capability practically unusable even after the server-side change.

### 3. Exact files requiring changes?
| File | Change |
|---|---|
| `prisma/seedRbac.ts` | Grant `role.assign` to `ADMIN` in addition to `SUPER_ADMIN` |
| `src/app/actions/admin/roleActions.ts` | `changeUserRoleAction`: SUPER_ADMIN-target/newRole carve-out (§3.1); last-SUPER_ADMIN count active-status filter |
| `src/app/actions/admin/userActions.ts` | `setUserStatusAction`, `updateAdminUserAction`: widen guard + target-tier check (§3.2) |
| `src/app/actions/admin/orderActions.ts` | `updateOrderStatusAction`, `createAdminOrderAction`, `updateAdminOrderDetailsAction`: add `MANAGER` (§3.3) |
| `src/app/actions/admin/resellerAdminActions.ts` | `toggleResellerStatusAction`, `updateAdminResellerAction`: add `MANAGER` (§3.4) |
| `src/app/admin/settings/roles/page.tsx` | Widen guard to `["ADMIN","SUPER_ADMIN"]` (§3.5) |
| `src/components/admin/AdminSidebar.tsx` | Allow `ADMIN` to see the "Roles" nav item (§3.5) |
| `src/components/admin/settings/RoleManagementTable.tsx` | Hide `SUPER_ADMIN` option / disable SUPER_ADMIN rows for ADMIN viewers (§3.5) |

**Not required to change:** `prisma/schema.prisma`, `src/lib/admin/rbac.ts`, `src/lib/auth/serverAuth.ts` (`getHighestRole`/`hasAtLeast` remain available if useful for the target-tier checks above, but the checks as designed are simple enough to express as direct role-array comparisons without necessarily needing them — implementer's choice), `admin/layout.tsx`, and every file listed in §3.6.

### 4. Database impact?
**None.** No new column, table, or enum value. Every check in §3 compares data that already exists (`UserRole` rows, `User.status`).

### 5. Seed impact?
**Yes, one change:** `role.assign` gains a second grant, to `ADMIN` (§3.1). This is a data upsert via the existing idempotent `seedRbac.ts` mechanism (`grant()`, `seedRbac.ts:69-75`) — safe to run against production the same way the original `MANAGER`-role seed was designed to be (standalone, additive, doesn't touch product/order sample data). Same open item as the previous plan: this audit cannot confirm from a read-only pass whether `seedRbac.ts` has been run against production at all yet.

### 6. Security risks?
**Risks this design closes:** MANAGER previously had no legitimate way to do its job (manage resellers/customers/orders) without either over-provisioning it as ADMIN or leaving it read-only and impractical — this design gives it real, bounded operational authority without financial exposure. ADMIN previously had no way to onboard a peer administrator without SUPER_ADMIN intervention for every single grant — a bottleneck this closes.

**New risk surface to weigh, explicitly:**
- **ADMIN can now create other ADMINs, unsupervised by SUPER_ADMIN.** This is exactly what you asked for ("ADMIN can create ADMIN"), but it does mean a compromised or malicious ADMIN account can mint more ADMIN accounts before anyone with SUPER_ADMIN-level access notices — mitigated only by audit logging (§3.1 keeps `ROLE_CHANGED` logging intact) and design rule #2's explicit acceptance that ADMIN is not specially protected from other ADMINs.
- **ADMIN can now suspend/edit a peer ADMIN**, which the *previous* plan iteration specifically treated as a risk to close. This final model reverses that, per design rule #2. Flagging the reversal explicitly so it's a conscious choice, not a silent regression.
- **MANAGER gaining write access to orders/resellers/customers** widens MANAGER's blast radius from "can see everything, break nothing" to "can suspend a reseller, alter an order's status, edit a customer's contact info." None of this is financial by the definition in §3.3, but it is a real increase in what a compromised MANAGER account could disrupt operationally (e.g., mass-suspending resellers, or advancing orders through invalid-seeming but system-permitted states). No rate-limiting or anomaly-detection exists for this today, and building it is out of scope for this plan.

### 7. Migration requirements?
**None.** Confirmed by §4 — this is pure application-logic and one seed-data change.

### 8. Testing matrix?
See §5 below.

---

## 5. TEST PLAN

**Static:** `npm run lint`, `npx tsc --noEmit`, `npm run build` — unchanged standing requirement.

**Role-assignment matrix** (`changeUserRoleAction`, §3.1):
1. ADMIN assigns `ADMIN` to a `CUSTOMER` → succeeds, target becomes ADMIN, sessions revoked, `ROLE_CHANGED` logged.
2. ADMIN assigns `MANAGER`/`RESELLER`/`CUSTOMER` to any non-SUPER_ADMIN target → succeeds (regression + new capability).
3. ADMIN attempts to assign `SUPER_ADMIN` to anyone → rejected.
4. ADMIN attempts to change the role of an existing `SUPER_ADMIN` user (to anything) → rejected.
5. SUPER_ADMIN performs 1-4 → all succeed (regression — SUPER_ADMIN retains full authority).
6. Any actor attempts to change their own role → still rejected (unchanged rule).
7. Last-active-SUPER_ADMIN demotion, with a second **suspended** SUPER_ADMIN present → rejected after the active-status-filter fix (previously would have wrongly succeeded).
8. MANAGER attempts to call `changeUserRoleAction`/`getRoleAssignableUsersAction` directly → rejected (no `role.assign`).

**Identity-management matrix** (`setUserStatusAction`/`updateAdminUserAction`, §3.2):
9. ADMIN suspends/edits a `RESELLER` or `CUSTOMER` → succeeds (regression).
10. ADMIN suspends/edits a peer `ADMIN` → succeeds (new, deliberate per design rule #2).
11. ADMIN suspends/edits a `MANAGER` → succeeds.
12. ADMIN attempts to suspend/edit a `SUPER_ADMIN` → rejected.
13. MANAGER suspends/edits a `RESELLER` or `CUSTOMER` → succeeds (new).
14. MANAGER attempts to suspend/edit an `ADMIN`, another `MANAGER`, or a `SUPER_ADMIN` → rejected in every case.
15. Self-suspend still blocked for every role (regression).
16. Last-active-SUPER_ADMIN suspend guard still fires correctly (regression).

**Order/reseller operations matrix** (§3.3-3.4):
17. MANAGER calls `updateOrderStatusAction`, `createAdminOrderAction`, `updateAdminOrderDetailsAction` → succeeds; underlying wallet-ledger side effects (hold release, profit accrual) still fire exactly as they do for ADMIN (regression on `OrderService.updateOrderStatus`, unmodified).
18. MANAGER calls `toggleResellerStatusAction` (approve and suspend) and `updateAdminResellerAction` → succeeds.
19. MANAGER calls `verifyOrderDepositProofAction`, `createAdminResellerAction`, or `ensureResellerWalletAction` → rejected (kept ADMIN/SUPER_ADMIN-only per §3.3-3.4, pending your confirmation on those three).
20. MANAGER calls anything in `financeActions.ts`, `catalogActions.ts`, `couponActions.ts`, `settingsActions.ts`, `mediaActions.ts` → rejected in every case (regression — the core "no financial authority" guarantee).

**UI matrix** (§3.5, if included in this pass):
21. ADMIN visiting `/admin/settings/roles` → page loads (previously redirected to `/admin`).
22. ADMIN's role `<select>` on that page never offers `SUPER_ADMIN`, and any row for an existing SUPER_ADMIN user is disabled/non-interactive.
23. MANAGER visiting `/admin/settings/roles` directly by URL → still redirected (MANAGER never gains `role.assign`).

**Regression sweep:** confirm via `git diff` that the only files touched match exactly the §4 file list — no financial, catalog, coupon, settings, or reporting guard is present in the diff.

---

## 6. Open Questions — Waiting for Your Confirmation Before Any Implementation

1. **§3.4:** Should `toggleResellerStatusAction` really give MANAGER both approve *and* suspend, since they're one function today — or is splitting them into two separate actions (bigger change) actually what "approve if current workflow supports it" was asking for?
2. **§3.3-3.4:** Confirm the three borderline exclusions — `verifyOrderDepositProofAction`, `createAdminResellerAction`, `ensureResellerWalletAction` — should stay ADMIN/SUPER_ADMIN-only, as recommended, or should any of them extend to MANAGER too?
3. **§3.5:** Ship the UI changes (ADMIN access to `/admin/settings/roles`, role-list filtering) in the same pass as the server-side logic, or land the server-side enforcement first and treat the UI as a fast-follow?
4. **§4, Security risks:** Explicit sign-off that ADMIN-can-manage-peer-ADMIN (a reversal from the previous plan iteration) is intentional, per design rule #2.

No code has been written. No migration created. Nothing committed or pushed.
