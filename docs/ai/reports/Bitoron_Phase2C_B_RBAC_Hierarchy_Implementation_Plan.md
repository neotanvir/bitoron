# Bitoron.bd — Phase 2C-B: RBAC Hierarchy Hardening — Implementation Plan

**Type:** Read-only planning document. No code, schema, or seed data was touched; nothing was committed or pushed.
**Codebase:** commit `d579094`.
**Convention:** every line is labeled **CURRENT STATE** (cited `file:line`), **PROPOSED DESIGN** (my recommendation, no citation because it doesn't exist yet), or **IMPLEMENTATION PLAN** (what would change, if approved).

---

## 1. Current RBAC State

### 1.1 Data model (`prisma/schema.prisma`)

| Model | Lines | Shape |
|---|---|---|
| `Role` | `288-297` | `id`, `name` (`@unique`, free-text string), `description` |
| `Permission` | `299-307` | `id`, `key` (`@unique`), `description` |
| `UserRole` | `309-319` | join table, composite PK `[userId, roleId]` (`318`), `@@index([roleId])` |
| `RolePermission` | `321-330` | join table, composite PK `[roleId, permissionId]` (`328`) |

A user can hold multiple `UserRole` rows at the schema level, but the application enforces exactly one via `changeUserRoleAction` replacing all of a target's roles in one transaction (`roleActions.ts:124-126`, detailed below).

### 1.2 Seeded roles/permissions — `prisma/seedRbac.ts`

- 5 `Role` rows: `SUPER_ADMIN`, `ADMIN`, `MANAGER`, `RESELLER`, `CUSTOMER` (`seedRbac.ts:15-21`).
- 6 `Permission` keys, only one enforced anywhere: `role.assign` (`seedRbac.ts:33`), granted **only** to `SUPER_ADMIN` (`seedRbac.ts:51`). The other 5 (`withdrawal.approve`, `refund.issue`, `wallet.adjust`, `pricing.update`, `settings.financial.update`) are granted to `ADMIN` + `SUPER_ADMIN` (`seedRbac.ts:53-64`) but — per the file's own comment (`seedRbac.ts:9-12`) and confirmed by a repo-wide grep for `requirePermission(` — **none of the 5 are checked by any guard anywhere.** They are inert.
- **Not verified as executed against production** in this audit — this is a read-only pass with no DB access. Whether `seedRbac.ts` has actually been run against the live database is outside what I can confirm here; flagged in §7.

### 1.3 Role hierarchy helpers — `src/lib/admin/rbac.ts`

```
ROLE_VALUES = ["SUPER_ADMIN","ADMIN","MANAGER","RESELLER","CUSTOMER"]   // rbac.ts:5
ROLE_RANK   = { SUPER_ADMIN:5, ADMIN:4, MANAGER:3, RESELLER:2, CUSTOMER:1 }  // rbac.ts:20-26
hasAtLeast(role, minimum)                                                // rbac.ts:33-35
```
**`hasAtLeast` has zero call sites anywhere in the codebase** (confirmed by grep) — it is dead code today.

### 1.4 Server-side enforcement — `src/lib/auth/serverAuth.ts`

- `requireRole(allowedRoles)` (`serverAuth.ts:129-147`): loads the caller's `roles: string[]` via `getCurrentUserRolesAndPermissions` (`serverAuth.ts:90-123`, one Prisma join, deduped per-request via React `cache()`) and does **literal string-array membership** — no rank comparison of any kind.
- `requirePermission(requiredPermissions)` (`serverAuth.ts:153-171`): same shape, checks the permission-key array instead.
- `getHighestRole(roles: string[])` (`serverAuth.ts:179-189`): added in Phase 2C-A specifically to support rank-aware checks (its own doc comment says as much, `serverAuth.ts:173-178`) — **also has zero call sites anywhere in the codebase.** This is the single most important finding of this audit: **the rank-comparison machinery this task needs already exists and was built for exactly this purpose, but nothing calls it yet.**

### 1.5 Role-management action — `src/app/actions/admin/roleActions.ts`

`changeUserRoleAction` (`roleActions.ts:77-149`) is, per its own doc comment, "the sole runtime path that can grant ADMIN/MANAGER/SUPER_ADMIN in the whole codebase" (`roleActions.ts:64-67`). Gated by `requirePermission("role.assign")` (`roleActions.ts:83`) — since only `SUPER_ADMIN` holds that permission (§1.2), **this action is already, today, callable by SUPER_ADMIN only.**

Its guards, precisely:
- Self-targeting blocked unconditionally: `if (input.userId === admin.id) return {success:false, ...}` (`roleActions.ts:89-91`).
- Last-`SUPER_ADMIN` demotion guard (`roleActions.ts:104-117`): counts other `UserRole` rows with `role.name === "SUPER_ADMIN"` and `userId !== target.id` (`roleActions.ts:105-110`). **This count does not filter by `user.status === "ACTIVE"`** — contrast with §1.6 below, where the equivalent suspend-side guard does. This is a real, precise gap: demoting the current SUPER_ADMIN would be allowed if the "other" SUPER_ADMIN the count finds is itself suspended, leaving zero *active* SUPER_ADMINs even though the count said "1 other."
- Session invalidation: `prisma.session.deleteMany({where:{userId:target.id}})` runs inside the **same** `$transaction` array as the role change (`roleActions.ts:124-141`, specifically `127`) — atomic, not a separate step that could fail independently. **Confirmed: every role change is session-invalidating.**
- Audit logging: `prisma.auditLog.create` with `action: "ROLE_CHANGED"`, `details: { fromRoles, toRole, reason }` (`roleActions.ts:128-140`), inside the same transaction. **Confirmed: every role change is audit-logged with a real before/after diff.**

### 1.6 Identity-management actions — `src/app/actions/admin/userActions.ts`

Two functions matter here, and **both currently treat every `ADMIN`-or-`SUPER_ADMIN` caller identically, with zero rank check on the target:**

- `setUserStatusAction(userId, status)` (`userActions.ts:161-215`): guard is `requireRole(["ADMIN","SUPER_ADMIN"])` (`userActions.ts:166`) — no distinction between the two. Two guards exist, both narrower than a full rank check:
  - Self-suspend blocked: `if (status==="SUSPENDED" && userId===admin.id) return {success:false,...}` (`userActions.ts:168-170`).
  - Last-active-SUPER_ADMIN suspend guard (`userActions.ts:180-194`): counts `UserRole` rows where `role.name==="SUPER_ADMIN"`, `userId!==userId`, **and `user: { status: "ACTIVE" }`** (`userActions.ts:181-186`) — this one *does* filter by active status, unlike §1.5's count. **There is no check anywhere in this function for whether the target is another `ADMIN`, or a non-last `SUPER_ADMIN`.**
- `updateAdminUserAction(input)` (`userActions.ts:116-149`): edits any user's `name`/`email`/`phone`. Guard is `requireRole(["ADMIN","SUPER_ADMIN"])` (`userActions.ts:120`) — **no rank check of any kind.**

### 1.7 Admin layout / navigation gating

- `admin/layout.tsx:19`: `requireRole(["ADMIN","SUPER_ADMIN","MANAGER"])` — the outer gate for the entire `/admin` area, all three admin-tier roles admitted equally (correct — this is coarse routing, not fine-grained authorization).
- `admin/settings/roles/page.tsx:23`: `requireRole(["SUPER_ADMIN"])` — the role-management page itself is already SUPER_ADMIN-only, re-checked independently of the layout (`admin/settings/roles/page.tsx:16-19`'s own comment explains why: an ADMIN/MANAGER hitting the URL directly must redirect, not see a broken screen).
- `AdminSidebar.tsx`'s `NAV_ITEM_ROLES` map hides the "Roles" nav entry from everyone except `SUPER_ADMIN` (confirmed present, not re-quoted here since it's UI-only defense-in-depth on top of the page-level check above).
- `RoleManagementTable.tsx:59-63,111`: client-side also blocks self-targeting and disables the row's own `<select>` — UI-layer redundancy on top of the server check in `roleActions.ts:89-91`.

### 1.8 MANAGER's current access — everywhere it appears

A repo-wide search for every `requireRole([...])` call confirms `MANAGER` is admitted in **exactly four places**, all read-only:

| File:line | Action | Nature |
|---|---|---|
| `notificationActions.ts:22,47,63` | mark notifications read | Own-notification writes, non-financial |
| `orderActions.ts:102` | `getAdminOrdersAction` | Read-only order list (the function contains no write) |
| `resellerAdminActions.ts:157` | `getAdminResellersAction` | Read-only reseller list |
| `userActions.ts:49` | `getAdminUsersAction` | Read-only user list |

**Every other `requireRole([...])` call in `src/app/actions/**` that includes `ADMIN`/`SUPER_ADMIN` is `["ADMIN","SUPER_ADMIN"]` with no `MANAGER`** — confirmed exhaustively via `grep -rn "requireRole(\[" src/app/actions`, covering `financeActions.ts` (7 guards), `catalogActions.ts` (13 guards, including all pricing/product-cost writes), `couponActions.ts` (5), `settingsActions.ts` (7), `resellerAdminActions.ts` writes (4), `orderActions.ts` writes (4), `mediaActions.ts`, `inventoryActions.ts`, `dashboardActions.ts`, `reportActions.ts` (3). **MANAGER has zero financial, pricing, or settings authority anywhere today.**

### 1.9 Reseller suspension / session logic — `resellerAdminActions.ts:523-575`

`toggleResellerStatusAction` — gated `requireRole(["ADMIN","SUPER_ADMIN"])` (`resellerAdminActions.ts:528`). On `SUSPENDED`, sets the linked `User.status = "SUSPENDED"` and deletes their sessions, both inside the same `$transaction` as the reseller-status write (`resellerAdminActions.ts:550-552`); reverses on reactivation if the user had been suspended this way (`resellerAdminActions.ts:553-555`). This action operates on `RESELLER`-tier accounts only, never admin-tier targets — **not affected by the hierarchy question this phase addresses**, included here only for completeness per your audit checklist.

### 1.10 Audit logging infrastructure — `AuditLogService.ts`

`logAction()` (`AuditLogService.ts:29-71`) accepts a structured `details?: Record<string, unknown>` alongside `remarks` (`AuditLogService.ts:11-12`, merged at `32-33`) — this was widened in Phase 2C-A specifically so `ROLE_CHANGED` could carry a real before/after diff. It's used correctly by `changeUserRoleAction` (§1.5). No change needed here for this phase.

---

## 2. Current ADMIN / SUPER_ADMIN / MANAGER Behavior — Direct Answers to Your 14 Questions

| # | Question | Answer | Evidence |
|---|---|---|---|
| 1 | Can ADMIN currently modify another ADMIN? | **Role: NO.** **Status/suspend: YES.** **Profile fields: YES.** | Role change blocked entirely (no `role.assign`, `roleActions.ts:83`, `seedRbac.ts:51`). `setUserStatusAction` (`userActions.ts:166`) and `updateAdminUserAction` (`userActions.ts:120`) both admit any ADMIN caller against any target with no rank check. |
| 2 | Can ADMIN modify SUPER_ADMIN? | **Role: NO.** **Status/suspend: YES, unless it's the last one.** **Profile fields: YES, always.** | Same guards as Q1 — `setUserStatusAction`'s only SUPER_ADMIN-specific check is the *last-active-SUPER_ADMIN* count (`userActions.ts:180-194`), which does not stop an ADMIN from suspending a SUPER_ADMIN when a second one exists. `updateAdminUserAction` has no SUPER_ADMIN-awareness at all. |
| 3 | Can ADMIN grant ADMIN? | **NO.** | `role.assign` is SUPER_ADMIN-only (`seedRbac.ts:51`); `requirePermission("role.assign")` (`roleActions.ts:83`) rejects any ADMIN caller before reaching any role-specific logic. |
| 4 | Can ADMIN grant SUPER_ADMIN? | **NO.** | Same as Q3 — the permission gate is role-agnostic about *which* role is being granted; ADMIN can't reach the function at all. |
| 5 | Can MANAGER grant any privileged role? | **NO.** | Same permission gate; MANAGER never holds `role.assign` (`seedRbac.ts` grants it only to `SUPER_ADMIN`, line 51). Also blocked at the page (`admin/settings/roles/page.tsx:23`) and hidden from nav (`AdminSidebar.tsx`'s `NAV_ITEM_ROLES`). |
| 6 | Can anyone change their own role? | **NO.** | `roleActions.ts:89-91` rejects `input.userId === admin.id` unconditionally — applies even to SUPER_ADMIN. Also blocked/disabled in the UI (`RoleManagementTable.tsx:59-63,111`). |
| 7 | Can SUPER_ADMIN create ADMIN/MANAGER through the current UI? | **YES — already fully working.** | `/admin/settings/roles` → `RoleManagementTable`'s per-row `<select>` offers all 5 `ROLE_VALUES` (`RoleManagementTable.tsx:115-119`) → `changeUserRoleAction`. No implementation gap here. |
| 8 | Is the current `role.assign` permission sufficient? | **YES, for the requirements as stated.** Every "ADMIN cannot X a role" requirement is already trivially satisfied because ADMIN has *no* role-assignment capability at all — a flat, non-delegated permission is sufficient precisely because this phase does not ask for ADMIN to gain any partial role-management authority. | §1.5, §2 rows 3-4 |
| 9 | Does the current role hierarchy need a stronger rank check? | **YES — but only in two functions, both already identified.** The rank primitives (`ROLE_RANK`, `hasAtLeast`, `getHighestRole`) already exist and are unused. | §1.3, §1.4, §1.6 |
| 10 | Are all role changes session-invalidating? | **YES**, for the one path that grants roles. | `roleActions.ts:127`, inside the same transaction as `124-141`. |
| 11 | Are role changes audit logged? | **YES**, with a real before/after diff. | `roleActions.ts:128-140`. |
| 12 | Is the last-SUPER_ADMIN protection complete? | **NO — one precise gap.** Suspend-side (`userActions.ts:181-186`) filters by `user.status === "ACTIVE"`; demote-side (`roleActions.ts:105-110`) does not. A demotion could theoretically be allowed while leaving zero *active* SUPER_ADMINs if the "other" one found is itself suspended. | §1.5, §1.6 |
| 13 | Are there any financial actions where MANAGER is accidentally permitted? | **NO — confirmed clean.** Every financial/pricing/settings guard is `["ADMIN","SUPER_ADMIN"]` with no exceptions, exhaustively verified. | §1.8 |
| 14 | Are there any places where ADMIN and SUPER_ADMIN are currently treated identically but should now differ? | **YES — exactly two functions:** `setUserStatusAction` and `updateAdminUserAction`. Every *other* `["ADMIN","SUPER_ADMIN"]` guard (financial, catalog, coupons, settings, reseller/order writes) is an **operational** action the requirements explicitly say ADMIN should retain ("Retain the currently approved financial authority... manage normal operational areas") — those must **not** change. | §1.6, §1.8 |

---

## 3. Required Hierarchy Changes — PROPOSED DESIGN

Given the answers above, the gap is narrow and precise: **two functions need a rank check added, and one count query needs an existing filter pattern copied into it.** Nothing else in the ~45-action guard surface needs to change.

### 3.1 The rank rule itself

Reusing the already-built, already-unused `getHighestRole()` (`serverAuth.ts:179-189`) and `ROLE_RANK`/`hasAtLeast()` (`rbac.ts:20-26,33-35`) — no new primitives needed:

```
canManageAdminTarget(actorRole, targetRole):
  if actorRole === "SUPER_ADMIN": true   // ultimate authority — still subject to the
                                          // existing last-active-SUPER_ADMIN guards
  return ROLE_RANK[actorRole] > ROLE_RANK[targetRole]   // strictly greater, no peers
```

Applied only when the **target** holds an admin-tier role (`ADMIN`/`SUPER_ADMIN`/`MANAGER` — `isAdminRole()`, already defined at `rbac.ts:28-30`); a target with no role or a `RESELLER`/`CUSTOMER` role is unaffected — those cases keep working exactly as they do today.

**Consequence table (this is the resulting behavior, not new code):**

| Actor | Can act on ADMIN | Can act on SUPER_ADMIN | Can act on MANAGER | Can act on RESELLER/CUSTOMER |
|---|---|---|---|---|
| SUPER_ADMIN | ✅ | ✅ (subject to last-active-SUPER_ADMIN guard) | ✅ | ✅ (unchanged) |
| ADMIN | ❌ (blocked — peer) | ❌ (blocked — superior) | ✅ (ADMIN outranks MANAGER, rank 4 > 3) | ✅ (unchanged) |
| MANAGER | n/a — MANAGER already has no write access to `setUserStatusAction`/`updateAdminUserAction` at all (§1.8) | n/a | n/a | n/a |

**One open question I'm flagging rather than deciding unilaterally:** your ASCII diagram draws `ADMIN` and `MANAGER` as *siblings* both reporting to `SUPER_ADMIN`, not a strict `SUPER_ADMIN > ADMIN > MANAGER` chain. I've kept the existing linear `ROLE_RANK` (`ADMIN`:4 above `MANAGER`:3) because (a) it already exists and changing it would ripple into `resolveAdminRole`/`isAdminRole`/every other `rbac.ts` consumer, and (b) nothing in your requirements says ADMIN *shouldn't* be able to manage a MANAGER account, only that MANAGER can't manage ADMIN/SUPER_ADMIN (which the sibling reading and the linear reading both satisfy identically). If you intended ADMIN and MANAGER to be mutually non-manageable peers as well (matching the literal sibling diagram), say so and the rule above changes to `ROLE_RANK[actorRole] > ROLE_RANK[targetRole] AND targetRole !== "MANAGER" unless actorRole === "SUPER_ADMIN"` — a one-line change to the rule, not a data-model change either way.

### 3.2 Where this rule applies

- **`setUserStatusAction`** (`userActions.ts:161-215`): before the existing self-suspend/last-SUPER_ADMIN checks, add: if the target holds an admin-tier role and `!canManageAdminTarget(actorRole, targetRole)`, reject with a clear error. Applies to both `SUSPENDED` and reactivation (`ACTIVE`) — the requirement text doesn't distinguish, and allowing an ADMIN to *reactivate* a peer ADMIN's suspended account they had no business suspending in the first place would be an equally real gap.
- **`updateAdminUserAction`** (`userActions.ts:116-149`) — **recommended, not explicitly mandated by your literal requirement text** (which says "role/security authority," and a name/email/phone edit is arguably not that). I recommend including it anyway: an ADMIN editing a peer ADMIN's email is security-adjacent (could redirect that account's password-reset flow), and leaving this one function un-hardened while hardening its sibling would be an inconsistent, easily-missed gap. Flagging explicitly for your approval rather than assuming.

### 3.3 The last-SUPER_ADMIN count-query fix

`changeUserRoleAction`'s count (`roleActions.ts:105-110`) gets the same `user: { status: "ACTIVE" }` filter `setUserStatusAction`'s equivalent already has (`userActions.ts:181-186`) — a one-line addition, no behavior change for the common case (both counts return the same answer whenever the "other" SUPER_ADMIN is active, which is the normal case), only closes the edge case in §2 row 12.

### 3.4 What explicitly does NOT change

- `role.assign` stays `SUPER_ADMIN`-only. No partial/delegated role-assignment capability is introduced for ADMIN. This is the minimal-change reading of your requirements (§2 row 8) and avoids inventing a new permission-delegation concept.
- Every financial/catalog/coupon/settings/operational `["ADMIN","SUPER_ADMIN"]` guard is untouched — these are the "retain the currently approved financial authority" / "manage normal operational areas" guards the requirements explicitly say must stay as-is.
- MANAGER's guard list is untouched — already fully compliant (§2 row 13, row 5).
- No new `Permission`/`RolePermission` rows, no new `Role`, no schema change, no migration.

---

## 4. Exact Files Requiring Modification — IMPLEMENTATION PLAN

| File | Function | Change |
|---|---|---|
| `src/app/actions/admin/userActions.ts` | `setUserStatusAction` (`161-215`) | Add admin-tier rank check before the existing guards, using `getHighestRole`/`hasAtLeast`/`isAdminRole` (already importable from `serverAuth.ts`/`rbac.ts`) |
| `src/app/actions/admin/userActions.ts` | `updateAdminUserAction` (`116-149`) | Same rank check — pending your confirmation per §3.2 |
| `src/app/actions/admin/roleActions.ts` | `changeUserRoleAction` (`77-149`) | Add `user: { status: "ACTIVE" }` filter to the last-SUPER_ADMIN count query (`105-110`), matching `userActions.ts:181-186` |

**No other file needs to change.** Specifically confirmed unnecessary: `rbac.ts` (helpers already exist), `serverAuth.ts` (`getHighestRole` already exists), `admin/layout.tsx`, `admin/settings/roles/page.tsx`, `AdminSidebar.tsx`, `RoleManagementTable.tsx`, `seedRbac.ts`, `prisma/schema.prisma`, and all financial/catalog/coupon/settings action files.

A small, optional shared helper (e.g. a `canManageAdminTarget` or `requireCanManageTarget` function placed in `rbac.ts` or `serverAuth.ts`) would avoid duplicating the same rank-check logic between the two `userActions.ts` functions — recommended for maintainability, still not a new file, just a new export in an existing one.

---

## 5. Database Impact

**None.** Every piece of data this change needs already exists: `UserRole` rows (to resolve `getHighestRole`), the `ROLE_RANK` constant (in-memory, not DB-backed), and `User.status` (already read by the existing last-SUPER_ADMIN guard). No new column, no new table, no new enum value.

## 6. Is a Migration Required?

**No.** Confirmed by §5 — this phase is pure application-logic hardening on top of data and helpers that already exist.

## 7. Are Seed Changes Required?

**No new seed changes.** `seedRbac.ts` already seeds everything this phase needs (`SUPER_ADMIN`/`ADMIN`/`MANAGER` roles, `role.assign` scoped correctly). One open item, not a seed *change* but a seed *verification*: this audit could not confirm whether `seedRbac.ts` has actually been executed against the production database (no DB access in a read-only audit). If it has not, `MANAGER` and the `role.assign` grant don't exist in production yet, and `/admin/settings/roles` would be non-functional for everyone including the seeded `SUPER_ADMIN` account until it's run — this is a pre-existing Phase 2C-A follow-up, not something Phase 2C-B introduces or needs to fix.

---

## 8. Security Risks

**Risks this phase closes:**
- An ADMIN account (lower trust than SUPER_ADMIN by design) suspending or locking out a peer ADMIN or a SUPER_ADMIN — currently possible (§2 rows 1-2), closed by §3.2.
- An ADMIN silently changing another admin-tier user's contact email, a plausible precursor to account takeover via password reset — currently possible, closed by §3.2 (if approved for `updateAdminUserAction`).
- The last-SUPER_ADMIN demotion edge case in §2 row 12 / §3.3.

**Risks this phase does not address (out of scope, noted for completeness, not recommended for this pass):**
- No 2FA, no login lockout, no IP allow-listing for admin-tier accounts — all explicitly out of scope per your standing instructions on prior phases.
- The reserved-but-unenforced permissions (`withdrawal.approve`, `refund.issue`, `wallet.adjust`, `pricing.update`, `settings.financial.update`) remain inert — fine, since this phase explicitly preserves the existing `["ADMIN","SUPER_ADMIN"]` guards rather than migrating them to permission checks.
- A compromised SUPER_ADMIN session remains maximally powerful, as intended by "SUPER_ADMIN is the ultimate authority" — no change proposed here.

**New risk surface introduced by the change itself:** essentially none — this is a *narrowing* of who can act on whom, not a widening. The only thing to get right is the rank-comparison logic itself (§3.1); a bug there could either be too permissive (defeats the purpose) or too restrictive (a SUPER_ADMIN locked out of managing an ADMIN, which — since SUPER_ADMIN's branch of `canManageAdminTarget` returns `true` unconditionally — is structurally impossible if implemented as designed).

---

## 9. Backward Compatibility Considerations

- **Existing role assignments are untouched.** This phase reads `ROLE_RANK`/`getHighestRole` against whatever `UserRole` rows already exist; it doesn't require re-seeding, re-migrating, or re-assigning anyone.
- **The `ADMIN` role is not renamed or removed**, per your explicit instruction — confirmed nothing in §3-4 touches `Role.name` values or the seed's role list.
- **No existing `ADMIN` user loses any *operational* capability** — every financial/catalog/coupon/settings guard stays exactly as permissive as it is today for ADMIN (§3.4). The only thing an existing ADMIN loses is the ability to suspend/edit *other admin-tier accounts* — a capability that, per your own requirements, it should never have had.
- **No existing SUPER_ADMIN loses any capability** — `canManageAdminTarget` returns `true` unconditionally for SUPER_ADMIN actors (§3.1), so every action a SUPER_ADMIN can take today remains available.
- **API/return shapes are unchanged** — both functions still return `{success, error?}`; the only new outcome is an additional `{success:false, error: "..."}` case, which every existing caller (`UsersManager.tsx` per the Phase 2C-A precedent) already knows how to render as a toast/error message.

---

## 10. Testing Plan

Given `CLAUDE.md`'s standing rule (no test framework chosen yet; verify with `npm run lint`, `npx tsc --noEmit`, `npm run build`, plus manual role-boundary verification), the same approach used for Phase 2C-A applies:

**Static:** `npm run lint`, `npx tsc --noEmit`, `npm run build`.

**Manual role-boundary matrix** (using the seeded accounts plus a manually-promoted second `ADMIN`/`SUPER_ADMIN`/`MANAGER` for the peer-interaction cases that need two of the same tier):
1. ADMIN attempts to suspend a peer ADMIN → rejected with a clear error, target's status unchanged, no `AuditLog` write (the rejection happens before any transaction starts).
2. ADMIN attempts to suspend a SUPER_ADMIN (with 2+ SUPER_ADMINs present) → rejected.
3. ADMIN suspends a MANAGER/RESELLER/CUSTOMER → still succeeds (regression check — this must keep working).
4. SUPER_ADMIN suspends a non-last SUPER_ADMIN → still succeeds, existing last-active guard still fires correctly when only one remains.
5. SUPER_ADMIN suspends an ADMIN or MANAGER → still succeeds (regression check).
6. (If `updateAdminUserAction` is included per §3.2) same six cases repeated for profile-field edits instead of suspension.
7. `changeUserRoleAction`'s last-SUPER_ADMIN demotion guard, with a *suspended* second SUPER_ADMIN present → demotion of the active one should now correctly be **blocked** (this is the bug fixed in §3.3 — confirm the "before" behavior would have wrongly allowed it, then confirm the "after" behavior blocks it).
8. Regression sweep: every existing financial action (withdrawal approve/reject, wallet credit, refund-adjacent flows, coupon/catalog/settings writes) still behaves identically for ADMIN and SUPER_ADMIN — confirmed via `git diff` showing zero changes to those files, plus a spot-check login as ADMIN exercising 2-3 of them.
9. MANAGER regression: confirm MANAGER's existing read-only access (users/resellers/orders lists, notifications) is completely unaffected — no file touched in this phase changes any MANAGER-admitting guard.

---

## 11. Rollback Considerations

No migration exists to roll back (§6). If the new rank checks need to be reverted post-deploy, the change is confined to two or three functions in two files — a `git revert` of the implementation commit fully restores prior behavior with no data cleanup, since no data is written or transformed differently by this phase (only read/compared). The one exception: if `changeUserRoleAction`'s count-query fix (§3.3) had already blocked a demotion that the old code would have allowed, reverting doesn't "undo" anything — it just returns to the old (buggy) permissive behavior. No irreversible state is created by shipping this phase.

---

## 12. Implementation Steps (Once Approved)

1. Add a shared `canManageAdminTarget(actorRole, targetRole)` (or equivalently-named) helper — likely in `rbac.ts` alongside `hasAtLeast`/`isAdminRole`, since it composes only those two plus `ROLE_RANK`.
2. Wire it into `setUserStatusAction` (`userActions.ts:161-215`), using `getHighestRole()` on both the caller's `admin.roles` and the target's `existing.roles` (already fetched at `userActions.ts:172-175` — no new query needed).
3. Wire it into `updateAdminUserAction` (`userActions.ts:116-149`) — pending your confirmation (§3.2) — the target's roles aren't currently fetched there (`userActions.ts:122` only selects the bare user), so this needs one additional `include: { roles: { include: { role: true } } }`.
4. Fix the last-SUPER_ADMIN count query in `changeUserRoleAction` (`roleActions.ts:105-110`) by adding `user: { status: "ACTIVE" }`.
5. Run the static verification gate (§10) and the manual role-boundary matrix (§10).
6. Review `git diff` to confirm the change surface matches exactly §4's file list and nothing else — the same "verify no financial permissions widened" discipline used in Phase 2C-A.
7. Commit only this scope; do not bundle with any unrelated change.

**Waiting for your approval on:**
- §3.1's open question (should ADMIN be able to manage MANAGER accounts, or are they meant to be non-overlapping siblings per your diagram?).
- §3.2's recommendation to also harden `updateAdminUserAction`, not just `setUserStatusAction`.

No code has been written. No migration created. Nothing committed or pushed.
