# Bitoron.bd — Phase 2C Independent RBAC & Security Audit

**Scope:** commit `fbf4a1a`
**Method:** static review of `prisma/schema.prisma`, Better Auth config (`src/lib/auth/`), `src/middleware.ts`, admin/reseller/customer layouts, server actions under `src/app/actions/**`, and supporting libs (`src/lib/admin/rbac.ts`, `src/lib/admin/access.ts`, `src/lib/services/AuditLogService.ts`).
**Status:** read-only audit. No code, schema, or data changed.

---

## 1. Current State

### 1.1 What roles exist?

There are **two parallel role representations** in the codebase today, and they disagree with each other:

| System | Where | Values | Status |
|---|---|---|---|
| **DB-backed RBAC** (`Role` / `UserRole` / `RolePermission` tables) | `prisma/schema.prisma:288-330`, loaded via `getCurrentUserRolesAndPermissions()` in [serverAuth.ts](src/lib/auth/serverAuth.ts:89) | Free-text role names. Seeded: `SUPER_ADMIN`, `ADMIN`, `RESELLER`, `CUSTOMER` ([prisma/seed.ts:14-36](prisma/seed.ts)). Referenced but **never seeded**: `MANAGER`. | **This is the one that actually gates every server action.** All `requireRole()` calls in `src/app/actions/**` use this. |
| **Legacy enum/string role** (`UserRoleType` enum, `AuthUserContext.role` singular field) | `prisma/schema.prisma:20-25` (enum, unused by any model column), [permissions.ts](src/lib/auth/permissions.ts:1), [types.ts](src/lib/auth/types.ts:1), `src/lib/database/models/user.ts:16` | `CUSTOMER \| RESELLER \| ADMIN \| STAFF` | Dead/legacy code path. `permissions.ts` (`isAdmin`, `isApprovedReseller`, `canManageProducts`, etc.) is not imported by any `requireRole`/`requirePermission` call site found in this audit — it appears to be a leftover from an earlier auth design (`User.role` is not even a column on the `User` model; the enum `UserRoleType` is declared but never used as a field type anywhere in the schema). |

Additionally, `src/lib/admin/rbac.ts` defines a **third, admin-UI-only** hierarchy:

```
ROLE_VALUES = ["SUPER_ADMIN", "ADMIN", "MANAGER", "RESELLER", "CUSTOMER"]
ROLE_RANK   = { SUPER_ADMIN: 5, ADMIN: 4, MANAGER: 3, RESELLER: 2, CUSTOMER: 1 }
```

This is the one that matches the hierarchy the roadmap wants (§2), but it is currently just a labeling/ranking helper for the admin UI (`isAdminUser`, `resolveAdminRole`, `hasAtLeast`) — `hasAtLeast` and the rank table are **not used to gate any server action today**. Every real authorization decision in server actions is a flat `requireRole(["ADMIN", "SUPER_ADMIN", ...])` allow-list, not a rank comparison.

**Finding:** three overlapping role vocabularies (enum, DB table, admin-UI hierarchy) is a real maintainability/security risk — it's easy for a future action to be written against the wrong one (as `permissions.ts` already is) and silently fail open or closed. Recommend consolidating on the DB `Role`/`UserRole` tables as sole source of truth, and deleting the dead `UserRoleType` enum, `AuthUserContext`/`permissions.ts`, and `src/lib/auth/types.ts`'s `UserRole` type once nothing references them.

### 1.2 How are roles stored?

- `Role` (id, unique `name`, description) — one row per role.
- `UserRole` (composite PK `userId+roleId`, `assignedAt`) — many-to-many join, a user can hold multiple roles simultaneously.
- `Permission` / `RolePermission` — a permission-key system exists in the schema and is loaded by `getCurrentUserRolesAndPermissions()` and exposed via `requirePermission()`, but **no seed data creates any `Permission` or `RolePermission` rows**, and no server action in `src/app/actions/**` calls `requirePermission()` — it is unused, dormant infrastructure. Every real check today is role-name-based, not permission-key-based.
- Admin UI "primary role" display picks the single most-privileged role a user holds via a hardcoded priority array (`userActions.ts:81`, duplicated logic also in `rbac.ts`'s `ROLE_RANK` — another place the two vocabularies could drift).

### 1.3 Who can change roles?

Grep across the codebase for every place a `UserRole` row is created:

| Call site | Role granted | Guarded by |
|---|---|---|
| [prisma/seed.ts:56-60](prisma/seed.ts) | any (seed-time) | N/A — not runtime code |
| [resellerAdminActions.ts:285, 320](src/app/actions/admin/resellerAdminActions.ts) (`createAdminResellerAction`) | `RESELLER` | `requireRole(["ADMIN","SUPER_ADMIN"])` ✅ |
| [sessionActions.ts:60](src/lib/actions/sessionActions.ts) (`completeResellerRegistrationAction`) | `RESELLER` | **`requireAuth()` only — any authenticated user, any existing role** ⚠️ |

**Finding — self-service role grant with no role check (Medium):** `completeResellerRegistrationAction` (`src/lib/actions/sessionActions.ts:50-77`) is a `"use server"` action that upserts the `RESELLER` role onto **whichever user calls it**, gated only by `requireAuth()` (valid session, any role). It is invoked from the client at [betterAuthClient.ts:119](src/lib/auth/betterAuthClient.ts) only when the "Become a Reseller" registration form is used, but as a Next.js Server Action it is a real network endpoint — any authenticated CUSTOMER (or even an ADMIN's own session) can call it directly and grant themselves the `RESELLER` role, bypassing the registration-flow UI entirely.

*Actual blast radius today is limited*, because holding the `RESELLER` role alone does not unlock money-moving capability: `createResellerOrderAction`, wallet views, etc. all additionally check `reseller.status === "ACTIVE"`, and a self-granted reseller profile is created with `status: "PENDING"` (`sessionActions.ts:67`) which requires separate admin approval (`toggleResellerStatusAction`, admin-only) before it does anything. So this is **not** a path to money or admin access by itself. It is still a real authorization gap (self-service privilege grant with no business-rule check — e.g. nothing stops an already-`SUSPENDED` reseller, or a user an admin deliberately did not want in the reseller program, from re-granting themselves the role) and should require either (a) checking the caller doesn't already hold a conflicting role, or (b) being folded into `AuthService.registerReseller`/an admin-reviewed queue rather than a bare self-grant. **No path exists anywhere in the codebase for a user to self-grant `ADMIN`, `SUPER_ADMIN`, or `MANAGER`** — every admin-role-creating write in the codebase is the seed script only. That is correct and is the important finding: the escalation ceiling for a compromised customer/reseller session is `RESELLER` (PENDING, inert), not `ADMIN`.

- **No admin-facing "change user's role" UI or server action exists at all.** `updateAdminUserAction` (`userActions.ts:114`) only edits `name`/`email`/`phone` — there's no way for an admin to promote a `CUSTOMER` to `ADMIN`, or demote an `ADMIN`, through the product today. The only ways an admin role is granted are the seed script and direct DB access. This is a **functionality gap**, not a vulnerability, but it directly blocks the SUPER_ADMIN hierarchy requested in §2 until a role-management action is built with hierarchy-aware guards (see §2.4).

### 1.4 Can privilege escalation happen?

Summary of every escalation vector checked:

| Vector | Verdict |
|---|---|
| Client can set its own role at registration (`RegisterInput.role`) | **Safe.** `betterAuthClient.ts:130` only ever sets the *local session cache's* display value to `"RESELLER"` after the server-side `completeResellerRegistrationAction` call has already succeeded/failed server-side; it does not itself write the role. The DB write is server-gated (see 1.3). |
| Client-supplied `role` param on any server action | **Not found.** No `requireRole`/user-mutation action in `src/app/actions/**` accepts a role value from the caller; admin actions that touch roles (`createAdminResellerAction`) always assign a fixed, hardcoded role (`RESELLER`) looked up server-side. |
| Middleware route protection bypass | Middleware (`src/middleware.ts`) only checks **cookie presence**, not role — by design, it delegates the real check to `requireRole()` in the server layout/actions. This is fine *as long as every admin/reseller page and action actually calls `requireRole`/`requirePermission` server-side*, which was spot-checked and holds true across `admin/*`, `reseller/*`, and `orders/*` actions reviewed. The client-only `AdminGuard` component (`src/components/admin/AdminGuard.tsx`) is explicitly documented in its own comment as UI-only ("A real deployment would also enforce this server-side via middleware") — it is backed by the real server check in `admin/layout.tsx:19` (`requireRole(["ADMIN","SUPER_ADMIN","MANAGER"])`), so this is correctly defense-in-depth, not the actual gate. |
| Reseller acting on another reseller's order/wallet (IDOR) | **Checked and safe** in the two places reviewed in depth: `orderNoteActions.ts` explicitly re-derives the caller's own `Reseller` row and compares `order.resellerId` before allowing read/write (`resolveOrderNoteAccess`, lines 21-37); `createResellerOrderAction` always binds `resellerId` to the authenticated reseller's own profile server-side, never from client input. **Not exhaustively verified** for every reseller action (e.g. wallet/profile actions) in this pass — recommend a follow-up pass specifically grepping every `reseller.findUnique({ where: { userId` vs. any action that takes a `resellerId`/`walletId` directly from client input without re-deriving it from the session. |
| Self-grant of `RESELLER` role | **Confirmed gap**, but inert (see 1.3) — inert because status stays `PENDING` and every money/ordering path additionally requires `ACTIVE` + admin approval. |
| Self-grant of `ADMIN`/`SUPER_ADMIN`/`MANAGER` | **Not possible** via any runtime code path found. |
| MANAGER role usable without being grantable | `MANAGER` is allowed into `/admin` by the layout (`admin/layout.tsx:19`) and by `notificationActions.ts`, but almost no other action accepts it (finance, catalog, orders, users, coupons, settings, reports — all `["ADMIN","SUPER_ADMIN"]` only) and **no seed or code path ever creates a `MANAGER` `Role` row or assigns it**. Net effect: MANAGER is currently dead/inconsistent, not exploitable — but see §2 for the intended design. |

**Overall escalation verdict: no path from `CUSTOMER`/unauthenticated to `ADMIN`/`SUPER_ADMIN` exists in the current codebase.** The one real gap (§1.3, self-grant of inert `RESELLER`) should be fixed but is low severity.

### 1.5 Are financial actions protected?

Yes, consistently, in every file reviewed:

- Deposit approval/rejection, withdrawal approval/rejection, manual wallet credit, reseller-profit release — all in `financeActions.ts` — are gated `requireRole(["ADMIN","SUPER_ADMIN"])` with **no `MANAGER` access**, which is the correct boundary (see §2.3).
- Withdrawal approve/reject use a **conditional `updateMany` claim pattern** (`where: { id, status: "Pending" }`, then check `claimed.count === 0`) inside a `$transaction`, specifically to prevent a double-approve/reject race — this was called out in the Phase 2B commit message ("withdrawal race safety") and the implementation matches that intent correctly (`financeActions.ts:352-375` shown for reject; approve follows the same pattern per the code comment above it).
- Wallet balance is **never read from a stored column** for authoritative decisions — `WalletProjectionService.getProjectedBalance()` recomputes from the immutable `WalletTransaction` ledger, and manual credits append ledger rows rather than mutating `Wallet.availableBalance` directly (`addWalletBalanceAction`). This is a sound "ledger is truth" pattern that resists a whole class of race/tampering bugs.
- Every financial mutation reviewed writes an `AuditLog` row in the same transaction as the mutation (see §9).
- Reseller-side order creation re-derives cost/MSP floor from the DB rather than trusting client-submitted `unitCost`/`minSellingPrice` (`orderActions.ts:154-160`, comment explicitly documents why) — prevents a tampered request from inflating reported reseller profit or undercutting the price floor.

No gaps found in financial-action authorization in the code paths reviewed.

---

## 2. Super Admin / Hierarchy Recommendation

Target hierarchy (per your request):

```
SUPER_ADMIN
    ADMIN
      MANAGER
        RESELLER
          CUSTOMER
```

The building blocks already exist (`src/lib/admin/rbac.ts`'s `ROLE_VALUES`/`ROLE_RANK`, and the DB `Role`/`UserRole` tables already accept arbitrary role names including `SUPER_ADMIN` and `MANAGER`). What's missing is (a) actually using rank comparisons to gate actions instead of flat allow-lists, and (b) a role-management surface. This section is a design, not an implementation — no code changes were made.

### 2.1 Permissions per role

| Role | Can do |
|---|---|
| **SUPER_ADMIN** | Everything ADMIN can, **plus**: grant/revoke `ADMIN`/`MANAGER`/`SUPER_ADMIN` roles on other users; view/modify system-level settings currently gated only by `["ADMIN","SUPER_ADMIN"]` in `settingsActions.ts` (delivery charges, reseller deposit defaults, profit clearance window) should become `SUPER_ADMIN`-only, since they're platform-economics levers, not day-to-day ops; impersonate/force-suspend other admins. Should be the **only** role that can create another `ADMIN` or `SUPER_ADMIN`. |
| **ADMIN** | Full operational control: catalog, orders, coupons, resellers (approve/suspend/create), users (suspend/reactivate/edit profile), deposits/withdrawals approval, reports, media. Cannot grant `ADMIN`/`SUPER_ADMIN` roles (only `SUPER_ADMIN` can) — this is the key hierarchy rule that prevents ADMIN-to-ADMIN or ADMIN-to-SUPER_ADMIN escalation via a compromised admin account. |
| **MANAGER** | Subset of ADMIN, **read + limited-write**: view orders/customers/resellers/reports, manage notifications (already true today), create/edit catalog content, respond to order notes/support. **No** access to: deposit/withdrawal approval, manual wallet credits, reseller-profit release, coupon financial value edits, system settings, user suspension, role grants. This matches the "manager runs day-to-day ops, can't move money" pattern already implicit in `financeActions.ts` excluding MANAGER. |
| **RESELLER** | Unchanged: own storefront, own orders, own wallet/withdrawals requests, own order notes — always scoped to their own `Reseller.id`, never another reseller's. |
| **CUSTOMER** | Unchanged: own cart/orders/wishlist/reviews/addresses. |

### 2.2 Hierarchy enforcement rule

Adopt `hasAtLeast(role, minimum)` (already defined, unused) as the actual gate for admin-tier actions, or — since a user can hold *multiple* roles in the join table — extend `requireRole()` in `serverAuth.ts` with a rank-aware variant, e.g. `requireMinRole(minimum: Role)` that takes the caller's highest-ranked role and compares against `ROLE_RANK`. Concretely:

- Any action that **grants or revokes a role** must additionally check: `ROLE_RANK[actingUser.highestRole] > ROLE_RANK[targetRole being granted]`, and only `SUPER_ADMIN` may grant `ADMIN` or `SUPER_ADMIN`. This is the standard "you can only grant roles below your own rank" rule and is what actually prevents privilege escalation once a role-management UI exists — without it, an `ADMIN` given the ability to "manage users" could trivially grant themselves `SUPER_ADMIN`.
- `SUPER_ADMIN` accounts should not be suspendable/editable by a plain `ADMIN` (`setUserStatusAction`/`updateAdminUserAction` currently have no such check — once role management exists, add a guard: an actor may only mutate users whose highest role rank is strictly below their own, except self-service on your own profile).
- Keep `MANAGER` out of every `requireRole([...])` list currently restricted to `["ADMIN","SUPER_ADMIN"]` for financial/destructive actions (this is already true today — preserve it explicitly rather than by omission as new actions are added).

### 2.3 Database impact

Minimal — the schema already supports this without migration:

- `Role.name` is a free-text unique string; seed `SUPER_ADMIN` (already present) and add a `MANAGER` row (currently missing from `prisma/seed.ts`).
- `UserRole` many-to-many already supports one user holding one role cleanly (a user should generally hold exactly one of `SUPER_ADMIN`/`ADMIN`/`MANAGER`/`RESELLER`/`CUSTOMER` at a time under this design, though the table doesn't need a uniqueness constraint to allow it — that's an application-level rule, not a schema one).
- **Recommended (non-urgent) schema addition:** an `AuditLog` action-type-specific enum or at least a documented set of `action` string constants for role changes (`ROLE_GRANTED`, `ROLE_REVOKED`) — currently `AuditLog.action` is a free string, which works but has no compile-time guardrail against typos in security-sensitive audit entries.
- No changes needed to `Permission`/`RolePermission` for this design (it stays role-name-based, matching how the codebase already works) unless you want fine-grained per-manager permission toggles later — that infrastructure already exists in the schema and is simply unused.

### 2.4 UI requirements

- New **Role Management** admin screen (`/admin/settings/roles` or similar), `SUPER_ADMIN`-only, listing users with a role selector constrained to ranks below the acting user's own rank.
- `AdminSidebar`/`AdminShell` nav items should be filtered by the same rank check server-side (via the already-fetched `adminUser.roles` in `admin/layout.tsx`), not just rendered and relying on the action call to reject — MANAGER shouldn't see a "Withdrawals" nav link that 100%-errors when clicked.
- Surface the acting user's role/rank prominently in the admin topbar (`AdminTopbar`) so managers/admins always know their own ceiling — reduces confused-deputy support tickets.
- `AdminGuard.tsx`'s access-denied screen should stay as-is (defense-in-depth UX), but should be updated to reflect the 5-role hierarchy instead of the current binary "admin or not."

### 2.5 Security rules (summary)

1. Only `SUPER_ADMIN` grants/revokes `ADMIN`/`SUPER_ADMIN`/`MANAGER`.
2. No role-management action may let an actor grant a role at or above their own rank ("no self-escalation, no lateral-into-peer-then-escalate").
3. Financial write actions (deposits, withdrawals, wallet credits, profit release, system financial settings) stay `ADMIN`+`SUPER_ADMIN` only — never `MANAGER`.
4. Every role grant/revoke, and every suspend/reactivate of an `ADMIN`-tier account, must write an `AuditLog` row (extends the pattern already used everywhere else) with both the actor and the before/after role.
5. `SUPER_ADMIN` accounts require the strongest auth posture available (see §3 password/session recommendations) since compromise of one is full-platform compromise.
6. Fix the self-service `RESELLER` grant gap (§1.3) as part of this work: require `completeResellerRegistrationAction` to check the caller doesn't already hold `ADMIN`/`SUPER_ADMIN`/`MANAGER` (an admin account has no business self-granting a reseller storefront) and ideally rate-limit/log it, since it's a role-mutating endpoint.

---

## 3. Password & Session Security

Verified against Better Auth config (`betterAuth.ts`), `passwords.ts`, `AuthService.ts`, and every action grepped for session/password handling.

| Capability | CUSTOMER | RESELLER | ADMIN/MANAGER | SUPER_ADMIN |
|---|---|---|---|---|
| **Change password** (while logged in) | ❌ Not implemented anywhere in the codebase | ❌ | ❌ | ❌ |
| **Reset password** (forgot-password flow) | ⚠️ Only if they have a real email — Better Auth's `sendResetPassword` explicitly no-ops for phone-derived sentinel emails (`isPhoneEmail` check, `betterAuth.ts:38`). A phone-only customer (Bitoron's primary, phone-first user base per the schema comments) **has no self-service password-recovery path at all.** | Same as CUSTOMER | Same, but admins are seeded with real emails so this is less likely to bite in practice | Same |
| **Invalidate own sessions** ("log out other devices") | ❌ Not implemented | ❌ | ❌ | ❌ |
| **Invalidate sessions (admin-initiated, on a target user)** | N/A (target only) | N/A (target only) | ✅ `AuthService.suspendUser` deletes all of the target's `Session` rows as part of suspension (`AuthService.ts:196-199`) — but only as a side effect of suspension, not as a standalone "force logout" action | ✅ same mechanism |
| **Password hashing algorithm actually used at login** | Better Auth's own scrypt-based hasher (per `prisma/seed.ts`'s comment and Better Auth's default `emailAndPassword` config — `betterAuth.ts` does not override `password.hash`/`password.verify`) | same | same | same |

**Finding — dead/mismatched password module (Low, but worth cleaning up):** `src/lib/auth/passwords.ts` implements `hashPassword`/`verifyPassword` using **Argon2id (or bcrypt fallback)** — a completely different, incompatible hash format from Better Auth's built-in scrypt hasher that actually verifies logins. It's called from `AuthService.registerUser` (`AuthService.ts:42`), which itself does **not** appear to be reachable from the live registration UI (the register page/`betterAuthClient.ts` calls `betterAuthReactClient.signUp.email(...)` directly, not `AuthService.registerUser`). If `AuthService.registerUser`/`registerReseller` were ever wired up to a live code path (e.g. a future admin "create user with password" action) without also writing the corresponding `Account.password` via Better Auth's own hasher, the resulting account would have a `User.passwordHash` value that never matches what the login flow checks (Better Auth authenticates against `Account.password`, not `User.passwordHash` — the schema even carries `passwordHash` on `User` *and* `password` on `Account` as separate fields, and only the seed script populates both correctly, using Better Auth's hasher for both). Recommend either deleting `AuthService`'s password-hashing path and `passwords.ts` entirely if genuinely unused, or making it produce/verify against Better Auth's own hasher so there's one hashing source of truth.

**Findings — session security:**
- **No self-service "change password while authenticated" flow (Medium).** Every role, including `SUPER_ADMIN`, must go through the forgot-password email flow to change a password — there's no "enter current password, set new one" form anywhere. Combined with the phone-only gap below, this means a large share of the customer base can never change or recover a password through the product at all.
- **Phone-only users cannot reset a forgotten password (Medium-High for a phone-first platform).** `isPhoneEmail()` deliberately suppresses the reset email for sentinel addresses, which is *correct* (never send mail to a fake address) but leaves no alternative recovery channel (SMS OTP, support-assisted reset) — this is a product gap that will generate real support burden and locked-out accounts, not just a theoretical audit finding.
- **No standalone "revoke my other sessions" action for any role**, including `SUPER_ADMIN`. Session invalidation only happens as a side effect of an admin suspending someone else. If a `SUPER_ADMIN`'s device/session is compromised, there is no self-service way for them (or another `SUPER_ADMIN`) to kill just that session without a full account suspend/reactivate cycle. Given `SUPER_ADMIN` is the highest-blast-radius account per §2.5, this should be prioritized alongside role-management work.
- Session config itself is reasonable: 7-day expiry, 1-day rolling update, 5-minute cookie cache (`betterAuth.ts:100-107`); `trustedOrigins` is a static allowlist rather than trusting proxy headers, which correctly avoids host-header-style trust issues.

---

## 4. Audit Logging

- `AuditLog` model (`schema.prisma:975-992`) captures actor, action, entity type/id, JSON `details`, IP/UA, timestamp — reasonable shape.
- **Consistently written** for the financial and reseller-management actions reviewed (deposit/withdrawal approve/reject, wallet credits, profit release, reseller create/update/status-change, user suspend/reactivate/update) — always inside the same `$transaction` as the mutation, which is the correct pattern (no "mutation succeeded but audit log silently failed" gap in the files reviewed).
- **Not written** for: role grants (`completeResellerRegistrationAction` — the one runtime role-mutation path today — writes no audit entry at all), catalog mutations (spot-checked `catalogActions.ts` — product/category/brand create/update calls don't appear to log to `AuditLog`, unlike the finance/user/reseller actions), or login/logout/password-reset events (Better Auth handles these internally; nothing in this codebase mirrors them into `AuditLog`).
- `action` and `entityType` are free-text strings with no enum/constant list — works today but has no compile-time protection against typos fragmenting a security-relevant audit trail (e.g. `"WITHDRAWAL_REJECTED"` vs a future typo`"WITHDRAWL_REJECTED"` would silently split the audit history for the same event type).
- **Recommendation:** (1) add an audit entry to `completeResellerRegistrationAction` immediately, since it's the one place a role actually changes at runtime today; (2) extend audit logging to catalog mutations before they's relied on for compliance/forensics; (3) once role-management (§2) ships, every grant/revoke must audit-log with before/after role and both actor and target — this is non-negotiable for a `SUPER_ADMIN` tier.

---

## 5. Summary of Findings

| # | Severity | Area | Finding |
|---|---|---|---|
| 1 | Medium | RBAC | `completeResellerRegistrationAction` lets any authenticated user self-grant the `RESELLER` role with only an auth check, no business-rule/role guard, and no audit log. Inert today (stays `PENDING`) but should be fixed before role management ships. |
| 2 | Medium | Passwords/Sessions | No self-service "change password" action exists for any role, including admins. |
| 3 | Medium-High | Passwords | Phone-only customers (the platform's primary user base) have no working password-recovery path at all — reset email is deliberately suppressed for phone-derived sentinel addresses with no alternative channel. |
| 4 | Low-Medium | Sessions | No standalone session-revocation ("log out other devices" / admin force-logout) action independent of full user suspension — notable given `SUPER_ADMIN` will be the highest-value target once implemented. |
| 5 | Low | Code hygiene | Two dead/legacy role systems (`UserRoleType` enum, `AuthUserContext`/`permissions.ts`) coexist with the real DB-backed RBAC system, risking a future action being written against the wrong one. |
| 6 | Low | Passwords | `src/lib/auth/passwords.ts` (Argon2/bcrypt) is hash-format-incompatible with Better Auth's own scrypt hasher; dangerous if ever wired into a live registration path without also going through Better Auth. |
| 7 | Low | Audit logging | Role grants and catalog mutations aren't audit-logged, unlike finance/user/reseller-status actions. |
| 8 | Informational | RBAC design | `MANAGER` role is referenced in the admin layout and one action file but never seeded/grantable, and the rank-based `hasAtLeast`/`ROLE_RANK` helpers in `rbac.ts` are unused — the hierarchy this audit was asked to design is partially scaffolded but not wired up. |
| — | None found | Financial actions | Deposit/withdrawal approval, wallet credits, and profit release are consistently `ADMIN`/`SUPER_ADMIN`-gated, race-safe (claim-pattern transactions), ledger-sourced (not stored-balance-sourced), and audit-logged. |
| — | None found | Privilege escalation to ADMIN/SUPER_ADMIN | No runtime path found from any lower role to `ADMIN`, `SUPER_ADMIN`, or `MANAGER`. |
| — | None found (spot-checked) | Reseller/customer separation | Order-note and reseller-order-creation actions correctly re-derive ownership server-side rather than trusting client-supplied IDs. |

---

## 6. Suggested Next Steps (not authorized to implement yet)

1. Fix Finding 1 (`completeResellerRegistrationAction` guard + audit log) — small, contained change.
2. Design and implement the `SUPER_ADMIN → ADMIN → MANAGER → RESELLER → CUSTOMER` role-management action + UI per §2, with rank-based grant restrictions.
3. Add self-service change-password action for authenticated users of every role.
4. Decide on a phone-based account-recovery mechanism (SMS OTP is the obvious fit given the phone-first design) to close Finding 3.
5. Add a standalone session-revocation action, prioritized for `SUPER_ADMIN`/`ADMIN` accounts first.
6. Remove or reconcile the dead role systems (`UserRoleType` enum, `permissions.ts`/`AuthUserContext`, `passwords.ts` if confirmed unused) in a follow-up cleanup PR — separate from the role-hierarchy feature work so it doesn't get entangled with a security-sensitive change.

**Waiting for approval before any implementation work begins**, per instructions.
