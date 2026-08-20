# Bitoron.bd — Phase 2C-A Implementation Plan

**Basis:** [Bitoron_Phase2C_RBAC_Independent_Audit.md](Bitoron_Phase2C_RBAC_Independent_Audit.md) (my audit) + [Bitoron_Phase2C_RBAC_Architecture_Review.md](Bitoron_Phase2C_RBAC_Architecture_Review.md) (Zcode's architecture review), both against commit `fbf4a1a`.
**Status:** Planning only. No code, schema, or migrations have been touched. Waiting for approval before implementation begins.

---

## 0. Scope for Phase 2C-A

**In scope (per your instruction):**
1. Real `SUPER_ADMIN` role separation (it currently has zero unique authority — see review §0/§1.6)
2. `ADMIN`/`MANAGER` hierarchy (MANAGER is currently unprovisionable and would render a broken UI if it existed)
3. Role management workflow (no action exists today to grant/change/revoke any role except a self-service `RESELLER` grant)
4. Permission foundation activation (`Permission`/`RolePermission` tables exist but are entirely dead — activate the mechanism, prove it with one real call site)
5. Password change for all roles (no such action exists today for any role)
6. Session invalidation on role change / password change
7. Audit logging for role changes

**Explicitly excluded from 2C-A** (per your instruction — will not be touched):
- 2FA / TOTP
- Break-glass recovery procedure
- IP address tracking / capture
- An advanced `/admin/logs` audit viewer
- Full permission migration (rewriting the ~45 existing `requireRole` call sites to `requirePermission`)

**Two small, closely-related items surfaced by both audits are *not* in your seven bullets.** I've kept them out of the core plan but flagged them separately in §6 as optional adjacent fixes, so you can accept or reject each on its own rather than have me silently fold them in:
- Last-admin / self-suspend guard on `setUserStatusAction`
- Session + `User.status` fix on reseller suspension (`toggleResellerStatusAction`)

---

## 1. Design Decisions for This Phase

These are the choices I'm locking in to keep 2C-A bounded. Flag now if you want a different call.

### 1.1 Role source of truth
Keep `Role.name` (free-text string in the DB, joined via `UserRole`) as the one canonical role store — this is already what every real `requireRole()` call site uses. **No change** to `UserRoleType` (the dead Prisma enum) or the legacy `permissions.ts`/`AuthUserContext` system — reconciling/deleting those is cleanup, not a security fix, and is left for a later pass so this change stays reviewable.

### 1.2 One role per user (enforced at the application layer, not the schema)
`UserRole` is a many-to-many table and nothing stops a user holding multiple roles today. For 2C-A, `changeUserRoleAction` (§3) will **replace** a user's existing admin-tier/reseller/customer role rows with the new one in the same transaction, so every user ends up holding exactly one of `SUPER_ADMIN | ADMIN | MANAGER | RESELLER | CUSTOMER`. This is an application invariant, not a DB constraint — acceptable for this phase since it's the only code path that will ever change roles.

### 1.3 Role management is SUPER_ADMIN-only, full stop
No ADMIN-can-manage-MANAGER nuance in this phase. `changeUserRoleAction` requires `SUPER_ADMIN`, no exceptions. This is the simplest way to make "real SUPER_ADMIN separation" true (SUPER_ADMIN becomes the *only* role with unique authority — that's the entire point) without designing a multi-level delegation model.

### 1.4 MANAGER's actual capability set this phase
Seeding a `MANAGER` role without deciding what it can do just reproduces the "broken UI" problem the review calls out (R7). Per your exclusion of "full permission migration," I'm **not** re-auditing and re-scoping all ~45 existing admin actions. Instead, 2C-A gives MANAGER a small, genuinely usable, read-only slice — enough that it's a real role, not a phantom one — and leaves every write/financial action exactly as restrictive as today (`["ADMIN","SUPER_ADMIN"]`, unchanged):

| Action (file) | Change |
|---|---|
| `getAdminUsersAction` (`userActions.ts`) | add `MANAGER` to the read guard |
| `getAdminResellersAction` (`resellerAdminActions.ts`) | add `MANAGER` to the read guard |
| `getAdminOrdersAction` (`orderActions.ts`) | add `MANAGER` to the read guard (already scopes by role; MANAGER gets the existing "admin view" branch, read-only) |
| `getSalesReportAction` / `getDailyReportAction` / `getBusinessReportAction` (`reportActions.ts`) | add `MANAGER` to the read guard |
| Notification actions (`notificationActions.ts`) | already admit MANAGER — unchanged |
| Everything else (catalog writes, coupons, finance, settings, user/reseller status changes, media) | **unchanged** — `["ADMIN","SUPER_ADMIN"]` only |

This directly matches the review's own target matrix (§5.2: MANAGER = "operations... view only" on resellers, no money) without attempting the full capability-matrix rollout it separately scoped as later work.

### 1.5 Permission foundation: activate, don't migrate
"Activation" means: the `Permission`/`RolePermission` tables get real seed data, and **one** real code path uses `requirePermission()` for the first time ever, proving the mechanism end-to-end. It does **not** mean retrofitting `requirePermission` onto existing `requireRole` call sites.

Curated permission set seeded this phase (all currently unused except the first):
- `role.assign` — granted to `SUPER_ADMIN` only; **wired into `changeUserRoleAction`** (real, load-bearing use)
- `withdrawal.approve`, `refund.issue`, `wallet.adjust`, `pricing.update`, `settings.financial.update` — seeded and granted to `ADMIN`+`SUPER_ADMIN` **for future use only**; not wired into any action this phase. Seeding them now means the SoD/maker-checker work the review scoped for Phase 2C.3 can adopt them later without another seed migration.

### 1.6 Session invalidation mechanism
Reuse the existing pattern (`AuthService.suspendUser` already does `prisma.session.deleteMany({ where: { userId } })`). Both new triggers (role change, password change) delete all of the affected user's `Session` rows **inside the same transaction as the change**, so there's no window where a stale session survives with old-role permissions or an old password. This is deliberately blunt (full logout, not selective) — consistent with "no session self-management" being out of scope for this phase.

---

## 2. Database Changes

**No Prisma schema migration is required for Phase 2C-A.** Every table this phase needs (`Role`, `Permission`, `RolePermission`, `UserRole`, `Session`, `AuditLog`) already exists in `schema.prisma` and is currently unused/underused, not missing. This is the single biggest risk-reducer for this phase — see §5.

The only database change is **seed data**:

| Change | Mechanism |
|---|---|
| Add `MANAGER` row to `Role` | Idempotent `prisma.role.upsert` (same pattern as existing `SUPER_ADMIN`/`ADMIN` rows in `prisma/seed.ts:14-24`) |
| Add 6 curated rows to `Permission` (`role.assign`, `withdrawal.approve`, `refund.issue`, `wallet.adjust`, `pricing.update`, `settings.financial.update`) | Idempotent `prisma.permission.upsert` (new — first-ever writes to this table) |
| Grant `role.assign` to `SUPER_ADMIN` via `RolePermission`; grant the other 5 to `ADMIN`+`SUPER_ADMIN` | Idempotent `prisma.rolePermission.upsert` (new — first-ever writes to this table) |

**One optional, non-required addition I'd flag for your call:** an `AuditLog.details` JSON shape convention for role/password-change entries (`{ fromRole, toRole }` / `{ event: "password_changed" }`) — no schema change (`details` is already `Json?`), just a documented convention in `AuditLogService`. Covered in §3.7.

I am **not** proposing any of the new columns the architecture review lists in its §6 (`twoFactorEnabled`, `failedLoginAttempts`, `lockedUntil`, `passwordChangedAt`, `Session.revocationReason`) — those all belong to the explicitly-excluded 2FA/lockout/break-glass work.

---

## 3. Files to Modify / Create

Grouped by the scope bullet they serve. Every action below follows the codebase's existing pattern: `"use server"`, `requireRole`/`requirePermission` first line, Prisma `$transaction`, `AuditLogService.logAction` in the same transaction, `revalidatePath` on success — matching `resellerAdminActions.ts` and `financeActions.ts` exactly, so this doesn't introduce a new pattern into the codebase.

### 3.1 Role/permission seed data — *new + modified*

- **New: `prisma/seedRbac.ts`** — exports `seedRolesAndPermissions(prisma)`, an idempotent function that upserts all 5 `Role` rows, the 6 `Permission` rows, and their `RolePermission` grants. Kept as its own module (not inlined into `prisma/seed.ts`) specifically so it can be run standalone against production (`npx tsx prisma/seedRbac.ts`) without touching the sample-product/sample-order data the rest of `seed.ts` creates — see §5 (migration risk) for why that separation matters.
- **Modify: `prisma/seed.ts`** — replace the existing inline 4-role upsert block (`seed.ts:14-36`) with a single call to `seedRolesAndPermissions(prisma)`, so there's one place role/permission seeding logic lives, not two. Low risk: upserts are behavior-preserving for the 4 existing roles (same names/descriptions), purely additive for the 2 new tables.

### 3.2 Rank/hierarchy helper — *modified*

- **`src/lib/admin/rbac.ts`** — no structural change; `ROLE_VALUES`/`ROLE_RANK`/`hasAtLeast` already exist and are exactly what's needed. This phase is what finally calls `hasAtLeast` from real code (§3.4).
- **`src/lib/auth/serverAuth.ts`** — add one small helper, `getHighestRole(roles: string[]): Role | null`, that maps a user's DB role-name array to the single highest-ranked `rbac.ts` `Role` (reuses `ROLE_RANK`). Needed by `changeUserRoleAction`'s last-SUPER_ADMIN check and by the optional guard in §6.1. This is additive — no existing export changes shape.

### 3.3 Role management workflow — *new*

- **New: `src/app/actions/admin/roleActions.ts`**
  - `getRoleAssignableUsersAction(params?: { search?, role? })` — thin wrapper around the same query shape as `getAdminUsersAction` (`userActions.ts:37-104`), returning each user's full role-name array (not just the collapsed "primary role" that action returns) since the role-management UI needs to show and change the actual assignment.
  - `changeUserRoleAction(input: { userId: string; newRole: "SUPER_ADMIN"|"ADMIN"|"MANAGER"|"RESELLER"|"CUSTOMER"; reason?: string })`:
    1. `const admin = await requirePermission("role.assign")` (implies `SUPER_ADMIN`, per §1.5's grant — also functions as the first real proof the permission layer works).
    2. Reject if `input.userId === admin.id` (no self-role-change through this path — prevents accidental self-lockout; a second SUPER_ADMIN must do it).
    3. Load the target's current roles.
    4. If the target currently holds `SUPER_ADMIN` and `newRole !== "SUPER_ADMIN"`: count other active `SUPER_ADMIN` holders; reject with a clear error if this would drop the count to 0 ("last SUPER_ADMIN" guard).
    5. Inside `prisma.$transaction`: delete the target's existing `UserRole` rows, create the new one, `prisma.session.deleteMany({ where: { userId: input.userId } })` (§1.6), `AuditLogService.logAction` with `action: "ROLE_CHANGED"`, `details: { fromRoles, toRole, reason }` (§3.7).
    6. `revalidatePath("/admin/settings/roles")`.

### 3.4 Real SUPER_ADMIN / ADMIN hierarchy enforcement — *modified*

- **`src/app/admin/layout.tsx`** — no change to the `requireRole` call itself (already correctly admits `MANAGER`); pass the resolved `adminUser.roles` through so nav filtering (§3.9) has what it needs without a second fetch. (It's already fetched here — this is just making it available, not adding a query.)
- MANAGER read-only admission per §1.4: modify the guard line in `userActions.ts` (`getAdminUsersAction`), `resellerAdminActions.ts` (`getAdminResellersAction`), `orderActions.ts` (`getAdminOrdersAction`), and `reportActions.ts` (the three report actions) from `["ADMIN","SUPER_ADMIN"]` to `["ADMIN","SUPER_ADMIN","MANAGER"]`. Five one-line diffs, no logic changes inside the functions.

### 3.5 Password change for all roles — *new + modified*

- **`src/lib/auth/authClient.ts`** — add `changePassword(input: { currentPassword: string; newPassword: string }): Promise<AuthResult>` to the `AuthClient` interface.
- **`src/lib/auth/types.ts`** — add the corresponding `ChangePasswordInput` type alongside the existing `ResetPasswordInput`/`ForgotPasswordInput`.
- **`src/lib/auth/betterAuthClient.ts`** — implement `changePassword` by calling `betterAuthReactClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })` (Better Auth's built-in email/password plugin method — already available since `emailAndPassword: { enabled: true }` is set in `betterAuth.ts:24`; no new plugin needed). `revokeOtherSessions: true` covers "session invalidation on password change" for every *other* device in one call from Better Auth itself; see §3.6 for why the current device's session also needs an explicit re-check.
- **New: `src/components/account/ChangePasswordForm.tsx`** — client component: current password, new password, confirm new password, calls `authClient.changePassword` via the existing `useAuth()`/`AuthProvider` pattern (mirrors `src/app/(auth)/reset-password/page.tsx`'s form shape and validation, reusing `PASSWORD_MIN_LENGTH` from `validation.ts:9`).
- **New: `src/app/profile/page.tsx`** — a minimal authenticated account page hosting `ChangePasswordForm`. Server component wrapper calls `requireAuth()` (redirect to `/login` on failure, same pattern as `admin/layout.tsx`). This is role-agnostic by design — the same page serves CUSTOMER, RESELLER, and admin-tier users, so there's exactly one password-change surface to build and test, not three. As a side effect, this also resolves the "phantom middleware protection" finding from both audits (`/profile/:path*` is already matched by `middleware.ts:74` but has never had a page behind it).
- **`src/components/auth/AccountMenu.tsx`** — add an "Account settings" link to `/profile` next to the existing "Dashboard" link (covers CUSTOMER and RESELLER, since both use the global header).
- **`src/components/admin/AdminTopbar.tsx`** — add a "Security" icon/link to `/profile` next to the existing logout button (covers ADMIN/MANAGER/SUPER_ADMIN, who don't see the global header).

### 3.6 Session invalidation on role change / password change — *covered above, one addition*

- Role change: handled inside `changeUserRoleAction`'s transaction (§3.3 step 5) — full session wipe for the target.
- Password change: `revokeOtherSessions: true` (§3.5) handles every session *other* than the one making the request. Better Auth's own `changePassword` endpoint keeps the calling session alive by design (so the user isn't logged out of the device they're using) — that's correct, standard behavior and requires no extra code.
- No changes needed to `middleware.ts` or `betterAuth.ts` session config for either trigger — both ride on Better Auth/Prisma's existing `Session` table and cascade delete (`Session.userId` → `User`, `onDelete: Cascade` already in schema).

### 3.7 Audit logging for role changes — *modified*

- **`src/lib/services/AuditLogService.ts`** — widen `LogActionInput.remarks?: string` to also accept a structured `details?: Record<string, unknown>`, merged into the JSON write (currently `details: remarks ? { remarks } : undefined` at `AuditLogService.ts:39` — becomes `details: { ...(remarks ? { remarks } : {}), ...(details ?? {}) }`). This is the only change to this file — no IP/UA capture added (explicitly excluded), no viewer added (excluded).
- `changeUserRoleAction` (§3.3) logs `action: "ROLE_CHANGED"`, `entityType: "User"`, `entityId: target.id`, `details: { fromRoles: string[], toRole: string, reason?: string }` — gives a real before/after diff for this one action type without building the general-purpose diff infrastructure the review scopes separately (2C.5.2).
- `changePasswordAction`-equivalent: since password change goes through Better Auth's own endpoint directly from the client (§3.5), there's no natural server-action interception point to audit-log it the same way. Two options, your call:
  - **(a) Recommended for this phase:** skip audit-logging password changes — Better Auth already updates `Account.updatedAt`, and adding a server-side hook is more surface than this phase needs.
  - (b) Add a thin `"use server"` wrapper (`src/app/actions/account/passwordActions.ts`) that calls `auth.api.changePassword` server-side (instead of the client calling Better Auth directly) purely so an `AuditLogService.logAction({ action: "PASSWORD_CHANGED", ... })` call can sit next to it. This adds one more file and moves the call server-side, which is slightly more consistent with "every other mutation in this codebase is server-actioned" but is extra work for a self-service, self-target action that's inherently already visible to the user who did it.
  - I'll default to **(a)** unless you say otherwise, since it keeps this bullet's footprint small — but let me know if you want role-change-style audit parity for password changes too, and I'll take a small revision to the plan before implementation.

### 3.8 Role management UI — *new*

- **New: `src/app/admin/settings/roles/page.tsx`** — server component, `requireRole(["SUPER_ADMIN"])` (redirect non-SUPER_ADMIN to `/admin` — mirrors `admin/layout.tsx:17-22`'s try/redirect shape), renders `AdminPageHeader` + a client table.
- **New: `src/components/admin/settings/RoleManagementTable.tsx`** — client component reusing existing primitives (`DataTable.tsx`, `SearchBar.tsx`, `ConfirmDialog.tsx`, `Badge.tsx` — same building blocks `resellers/page.tsx`/`customers/page.tsx` already use): user list with current role badge, a role `<select>` per row, and a `ConfirmDialog` before calling `changeUserRoleAction` (role changes are exactly the kind of destructive-ish action `ConfirmDialog` exists for elsewhere in this codebase).

### 3.9 Navigation — *modified*

- **`src/lib/admin/navigation.ts`** — add `{ label: "Roles", href: "/admin/settings/roles", icon: ShieldCheck }` to `adminNavItems`.
- **`src/components/admin/AdminSidebar.tsx`** — filter that one nav item to SUPER_ADMIN only, using the `roles` already threaded through from the layout (§3.4) via `useAdminRole()`/a small prop — avoids the "MANAGER sees a link that 404s/403s" version of the broken-UI problem for this specific new page. (I'm not doing a general nav-permission-matrix rewrite here — just gating the one item this phase adds.)

---

## 4. Full File List (for review)

**New (10):**
1. `prisma/seedRbac.ts`
2. `src/app/actions/admin/roleActions.ts`
3. `src/app/admin/settings/roles/page.tsx`
4. `src/components/admin/settings/RoleManagementTable.tsx`
5. `src/components/account/ChangePasswordForm.tsx`
6. `src/app/profile/page.tsx`
7-10. (test files — see §7)

**Modified (12):**
1. `prisma/seed.ts`
2. `src/lib/auth/serverAuth.ts`
3. `src/lib/services/AuditLogService.ts`
4. `src/lib/auth/authClient.ts`
5. `src/lib/auth/types.ts`
6. `src/lib/auth/betterAuthClient.ts`
7. `src/components/auth/AccountMenu.tsx`
8. `src/components/admin/AdminTopbar.tsx`
9. `src/app/actions/admin/userActions.ts` (MANAGER read guard only, per §1.4 — not the §6.1 optional guard)
10. `src/app/actions/admin/resellerAdminActions.ts` (MANAGER read guard only)
11. `src/app/actions/admin/orderActions.ts` (MANAGER read guard only)
12. `src/app/actions/admin/reportActions.ts` (MANAGER read guard only)
13. `src/lib/admin/navigation.ts`
14. `src/components/admin/AdminSidebar.tsx`

(14 modified, not 12 — corrected count; listed all above.)

**Unchanged, confirmed by design:** `src/middleware.ts` (already correctly protects `/profile/*`), `prisma/schema.prisma` (no migration), `src/lib/admin/rbac.ts` (already has what's needed), `betterAuth.ts` (no plugin/config change needed for `changePassword`).

---

## 5. Migration Risk

**Overall: Low.** The single biggest reason is that this phase requires **zero schema migrations** — every table involved already exists and is already in production use for its primary purpose (`Role`/`UserRole` gate every admin action today; `Permission`/`RolePermission` are empty but present; `Session` already cascades on user delete and is already bulk-deleted by `AuthService.suspendUser`).

| Risk | Assessment | Mitigation |
|---|---|---|
| Seeding `MANAGER` + permissions against **production** data | Low — pure additive upserts (new `Role` row, new `Permission`/`RolePermission` rows). Cannot fail on existing data since nothing references these new rows yet. | Ship `seedRbac.ts` as a standalone script specifically so it can run against prod (`npx tsx prisma/seedRbac.ts`) without also re-running `seed.ts`'s sample-product/order block, which is not idempotent-safe for a live store (§3.1). |
| `changeUserRoleAction` deleting `UserRole` rows | Medium if buggy — a bad `WHERE` clause could strip a role from the wrong user. | Scope the delete to `userId: input.userId` only, inside a transaction with the create, covered by the test in §7.2. Also protected by the last-SUPER_ADMIN count check preventing the worst-case outcome (total lockout). |
| Session wipe on role change hitting the *actor's own* session by accident | Low — explicitly guarded by the self-role-change rejection in §3.3 step 2 (an admin literally cannot target themselves with this action). | Covered by test in §7.2. |
| `revokeOtherSessions: true` on `changePassword` logging out a legitimate second device (e.g. reseller using phone + desktop) | Low-Medium, **behavioral, not a bug** — this is standard, expected security behavior for a password change, but is a real UX change users should be told about. | Show a clear "you'll be logged out on other devices" notice in `ChangePasswordForm` before submit. |
| Adding `MANAGER` to 5 read-guard allowlists | Low — these are `find many`/report reads, no writes, no financial data mutation possible through them. | Confirm each of the 5 actions is genuinely read-only before the one-line change (already true per code review in the audit — `getAdminOrdersAction`, `getAdminUsersAction`, `getAdminResellersAction`, and the 3 report actions have no mutation inside them). |
| New `/profile` route interacting with the existing (dead) `/profile/:path*` middleware matcher | Low — the matcher already exists and already redirects guests to `/login`; adding the page it was presumably meant to protect is the intended fix, not a new risk surface. | Manual verification: guest → `/profile` redirects to login; each role → `/profile` renders. |
| `AuditLogService.LogActionInput` signature widening (`remarks` + new optional `details`) | Very low — additive, optional parameter; every existing call site (29 per the review's inventory) continues to pass only `remarks` and is unaffected. | TypeScript compiler + `npm run build` will catch any accidental breakage immediately, per CLAUDE.md's pre-push gate. |

**No rollback plan beyond standard git revert is needed** — there is no migration to roll back. If `changeUserRoleAction` needs to be disabled post-deploy, removing the "Roles" nav item and blocking the route (or just not calling it) is sufficient; no data cleanup is required since role rows are ordinary `UserRole` upserts, reversible by another `changeUserRoleAction` call or direct DB fix.

---

## 6. Adjacent Fixes — Flagged, Not Included Unless You Approve

Both audits independently surfaced these as directly relevant to "real SUPER_ADMIN separation" and "session invalidation," but they weren't in your seven bullets, so I've kept them out of §3's core plan. Each is small; happy to fold either or both in before implementation if you want them.

### 6.1 Last-admin / self-suspend guard on `setUserStatusAction` (`userActions.ts:154-185`)
**Problem:** Today, any `ADMIN` can suspend any other `ADMIN` or the sole `SUPER_ADMIN` (including themselves), with no rank or "last one standing" check — this is Risk R4 in the architecture review. Without this fix, "real SUPER_ADMIN separation" is partly undermined: SUPER_ADMIN gains unique authority over *role changes* (§3.3) but a plain ADMIN could still suspend the only SUPER_ADMIN's account and lock the platform out of role management entirely.
**Fix (using the `getHighestRole` helper from §3.2):** reject if `target.id === admin.id` (no self-suspend); reject if suspending would drop active `SUPER_ADMIN` count to 0; reject if `rank(target) >= rank(admin)` unless `admin` is `SUPER_ADMIN`.
**Cost:** ~15 lines in one existing function, no new files.

### 6.2 Session + `User.status` fix on reseller suspension (`resellerAdminActions.ts:518-559`, `toggleResellerStatusAction`)
**Problem:** Suspending a reseller today only flips `Reseller.status`, never `User.status` or their sessions — a suspended reseller keeps a live login and can still view their dashboard (Risk R5). This is adjacent to, but distinct from, "session invalidation on role change/password change" — it's session invalidation on *status* change.
**Fix:** when `newStatus === "SUSPENDED"`, also set `User.status = "SUSPENDED"` and `prisma.session.deleteMany({ where: { userId: reseller.userId } })`, mirroring `AuthService.suspendUser`; reverse (`ACTIVE` → `status: "ACTIVE"` on `User`) on reactivation.
**Cost:** ~10 lines in one existing function, no new files.

**If you don't want either right now, say so explicitly and I'll drop them from the plan — this section exists purely so they're a visible decision, not a silent scope-creep.**

---

## 7. Testing Strategy

`CLAUDE.md` notes no test framework is chosen yet project-wide, and the only existing test file is `src/lib/auth/auth.test.ts`. This phase doesn't introduce a new framework — it follows whatever pattern `auth.test.ts` already uses, plus the project's standing pre-commit gate (`npm run lint`, `npx tsc --noEmit`, `npm run build`).

### 7.1 Static verification (mandatory, per `CLAUDE.md`)
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`

### 7.2 Targeted logic tests (new, colocated per `CLAUDE.md`'s testing rule)
- `src/app/actions/admin/roleActions.test.ts`:
  - Non-SUPER_ADMIN caller → `changeUserRoleAction` throws `AuthorizationError`.
  - SUPER_ADMIN targeting themselves → rejected, no DB write.
  - SUPER_ADMIN demoting the *only* `SUPER_ADMIN` → rejected, count check verified.
  - SUPER_ADMIN demoting one of *two* `SUPER_ADMIN`s → allowed; verify old `UserRole` rows deleted, new one created, target's `Session` rows deleted, one `AuditLog` row written with correct `fromRoles`/`toRole`.
  - Verify `role.assign` permission is actually loaded/checked (i.e., `requirePermission` path is exercised, not just `requireRole`) — this is the test that proves §1.5's "activation" claim is real, not just seeded-and-unused.
- `src/lib/services/AuditLogService.test.ts` (extend if it doesn't exist): `details` merges correctly with `remarks`; existing `remarks`-only call shape still produces identical output (regression guard for the 29 existing call sites).
- MANAGER read-guard additions: one assertion per action (`getAdminUsersAction`, `getAdminResellersAction`, `getAdminOrdersAction`, the 3 report actions) that a MANAGER-roled caller succeeds and an unrelated `CUSTOMER`/`RESELLER` caller still gets rejected — cheap regression coverage that MANAGER's read access didn't accidentally widen further than intended.

### 7.3 Manual / browser verification (required before marking this phase done, per `CLAUDE.md`'s UI rule)
Using the seeded accounts (`superadmin@bitoron.bd`, `admin@bitoron.bd`, `reseller@bitoron.bd`, `customer@bitoron.bd`) plus one manually-promoted `MANAGER` test account:

1. **Role management workflow:** log in as SUPER_ADMIN → `/admin/settings/roles` visible in nav → change a test user's role → confirm dialog → success → target's `AuditLog` entry appears with before/after → target's active session (open in a second browser) is immediately logged out on next navigation.
2. **Hierarchy:** log in as ADMIN → `/admin/settings/roles` nav item absent; direct navigation to the URL redirects to `/admin`; calling `changeUserRoleAction` directly (e.g. via browser devtools/fetch) still rejects with `AuthorizationError` — confirms the guard is server-side, not just hidden UI.
3. **MANAGER:** log in as the manually-promoted MANAGER → `/admin` loads (no broken UI); Orders/Users/Resellers/Reports pages load and show data (read-only); attempting any write action (e.g. edit a coupon, approve a withdrawal) is rejected server-side with a clear error, not a silent failure.
4. **Password change, all four roles:** for each seeded account, log in → `/profile` → change password with correct current password → success, still logged in on current device → log in from a second device/browser with the *old* password → rejected → log in with the *new* password → succeeds. Also verify: wrong current password → rejected with a clear error, no session/role side effects.
5. **Session invalidation cross-check:** open the same account in two browser sessions; change password (or, as SUPER_ADMIN, change that account's role) from one; confirm the *other* session is forced to re-authenticate on its next request, not just on next full page load with a stale cache hit (given the 5-minute Better Auth cookie cache noted in both audits — worth explicitly checking this doesn't mask the revocation for up to 5 minutes).
6. **Regression sweep:** spot-check that unrelated existing admin flows (catalog edit, withdrawal approval, coupon CRUD) still work unchanged for ADMIN/SUPER_ADMIN, since §3.4 touches the guard line in 4 files.

---

## 8. Suggested Sequencing (once approved)

Small, independently reviewable slices rather than one large diff:

1. `prisma/seedRbac.ts` + `prisma/seed.ts` update (seed data only — no app code depends on it yet, safest first step).
2. `serverAuth.ts` (`getHighestRole`) + `AuditLogService.ts` (`details` param) — small, low-risk shared plumbing.
3. `roleActions.ts` + its tests — the core role-management logic, testable in isolation before any UI exists.
4. `/admin/settings/roles` page + `RoleManagementTable` + nav entry — UI on top of step 3.
5. MANAGER read-guard widening (4 files, one line each) + tests.
6. Password change: `authClient.ts`/`types.ts`/`betterAuthClient.ts` + `ChangePasswordForm` + `/profile` page + `AccountMenu`/`AdminTopbar` links.
7. (If approved) §6.1 and/or §6.2 adjacent fixes, each as its own slice.
8. Full manual verification pass (§7.3) against a staging/preview deploy before merging to `main` (per `CLAUDE.md`'s "push to main deploys to production" rule).

---

## 9. Open Questions for You

1. §3.7 — audit-log password changes via a server-side wrapper (option b), or skip it this phase (option a, my default)?
2. §6.1 (last-admin/self-suspend guard) — include this phase, or defer?
3. §6.2 (reseller-suspension session fix) — include this phase, or defer?
4. Any objection to the MANAGER read-only slice in §1.4, or would you rather MANAGER get *zero* real capability this phase (i.e., seed the role but leave every guard untouched, accepting the "broken UI until 2C.3" tradeoff the architecture review flagged as R7)?

**Waiting for your approval (and answers to §9) before writing any code.**
