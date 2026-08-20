# Bitoron.bd — Phase 2C RBAC & Super Admin Architecture Review

**Role:** Independent senior software architect — design review only.
**Codebase:** Bitoron.bd @ commit `fbf4a1a`
**Stack:** Next.js 15 (App Router) · React 19 · TypeScript (strict) · Prisma 6 → PostgreSQL/Supabase · Better Auth 1.2 · Cloudinary.

> **Constraints honored:** No code modified. No migrations created. No commits. No features implemented. This document is analysis and design recommendation only.

> **Reading guide.** Sections marked **Current state** describe what exists today at `fbf4a1a`, every claim cited to `file:line`. Sections marked **Recommendation** are proposals for your approval; where I chose one design over another, I list the alternatives in §8 (Open decisions) so you can override.

---

## 0. Executive Summary

Bitoron's authorization **enforcement is consistent and server-side** — nearly every mutating action runs through `requireRole(...)` and scopes its queries by the requester's identity. That is a strong foundation. But the *model* on top of it is, today, a **single-privilege-class system**:

- **`ADMIN` and `SUPER_ADMIN` are functionally identical.** Across ~45 guarded server actions, every allowlist is `["ADMIN","SUPER_ADMIN"]`. There is **no** `requireRole(["SUPER_ADMIN"])`-only guard anywhere in the codebase. The hierarchy ranks in `rbac.ts:20-26` (`ROLE_RANK`) are computed but never enforced.
- **`MANAGER` is a phantom role.** It appears in 3 notification-action guards and the admin layout gate, but it is **never seeded and never assigned** (`seed.ts:14-36` seeds only SUPER_ADMIN/ADMIN/RESELLER/CUSTOMER). There is no code path that can produce a MANAGER. If one were created by hand, every non-notification admin page would render a broken UI (passes the layout gate, then every action throws `AuthorizationError`).
- **The fine-grained permission system is dead schema.** `Permission`, `RolePermission` (`schema.prisma:299-330`) and `requirePermission` (`serverAuth.ts:152-170`) exist but the function has **zero call sites** and the tables are **never written or read**.
- **There is no admin provisioning path.** No server action can create an ADMIN, MANAGER, or SUPER_ADMIN, or change any user's role. Admins are provisioned exclusively via `prisma db seed` or direct DB access — and those DB-only changes are **un audited**.
- **There is no separation of duties on money.** One ADMIN can set a product's price, place/advance the order, and approve the resulting reseller withdrawal. There is no `approver ≠ requester` rule on any payout.
- **Admin-tier accounts have no hardened controls:** no 2FA, no login lockout/throttling, no "change my password" flow for any logged-in user, no session self-management. A suspended *reseller* even keeps a live login (`toggleResellerStatusAction` flips only `Reseller.status`, not `User.status` or sessions).
- **Audit logging is write-heavy but forensically weak:** pervasive on catalog/finance/settings writes, but absent for login/logout/registration/role-changes; `ipAddress`/`userAgent` are never captured; no before/after diff; the `AuditLog` table is mutable; and there is **no `/admin/logs` viewer**.

**Verdict:** The platform's *auth* and *server-side role gates* are sound enough to build on. The *RBAC architecture* above them — hierarchy, provisioning, separation of duties, admin-tier hardening, and audit completeness — needs a deliberate Phase 2C pass before onboarding real operators beyond a single trusted admin.

### Top 5 risks (evidence in §4)
1. **Single-admin end-to-end payout fraud** — one ADMIN sets price, places order, approves withdrawal (`financeActions.ts:253`, `catalogActions.ts:473`, `orderActions.ts:163`). No SoD anywhere.
2. **Invisible privilege escalation** — the only way to grant/change a role today is direct DB access, which is unlogged; `RolePermission`/`Permission` tables are dead.
3. **Admin account takeover** — no 2FA, no lockout, unthrottled login (`betterAuth.ts` has no `rateLimit`); `AUTH_LOGIN_FAILED` event declared (`eventBus.ts:17,30`) but never published.
4. **Last-admin / self-lockout** — `setUserStatusAction` (`userActions.ts:154-185`) has no target-role check; an ADMIN can suspend a SUPER_ADMIN, or the last active admin.
5. **Suspended-reseller live session** — `toggleResellerStatusAction` (`resellerAdminActions.ts:518-559`) does not revoke sessions or set `User.status`.

---

## 1. Current State (as of `fbf4a1a`)

### 1.1 Better Auth configuration — `src/lib/auth/betterAuth.ts:9-108`

| Aspect | State | Evidence |
|---|---|---|
| Plugins | **None registered.** No `admin()` plugin, no `oneTimeToken`, no organization/2FA plugin, no `plugins:` key. | `betterAuth.ts:9-108` (absent) |
| Adapter | Prisma (PostgreSQL). | `betterAuth.ts:21-23` |
| `baseURL` / `secret` | Env-driven. | `betterAuth.ts:10-11` |
| `trustedOrigins` | Hardcoded static allowlist (`bitoron.bd`, `www.bitoron.bd`, optional `NEXT_PUBLIC_APP_URL`); explicitly distrusts forwarded host. ✅ | `betterAuth.ts:16-20` |
| `emailAndPassword` | `enabled`, `autoSignIn`. `sendResetPassword` callback calls `sendEmail` (skips phone-only sentinel emails; try/catch protects reset path from template errors). | `betterAuth.ts:24-55` |
| `emailVerification` | `sendOnSignUp: true`, `autoSignInAfterVerification: true`. **`requireEmailVerification` deliberately NOT set** — verification is informational, never a login gate (phone-first model). | `betterAuth.ts:56-82` |
| `user.additionalFields` | Only `phone` (required, unique). **No role/permission field exposed to Better Auth** — roles live entirely in the separate `UserRole`/`Role` tables. | `betterAuth.ts:89-99` |
| `session` | 7-day expiry, 1-day `updateAge`, 5-min cookie cache. | `betterAuth.ts:100-107` |
| Secondary storage | **None** — sessions persisted to DB `Session` table; no Redis/edge KV. | (absent) |
| `rateLimit` | **Not configured.** Better Auth's built-in rate limiting is off. | (absent) |
| Social providers | **None** — email/password only. | (absent) |
| `databaseHooks` | **None** — no `onUserCreate` to auto-assign CUSTOMER, no session lifecycle hooks. | (absent) |

**Client** (`betterAuthClient.ts`) mirrors the `phone` field via `inferAdditionalFields`. Notably, `login()` reads `res.data.user.role ?? "CUSTOMER"` (`betterAuthClient.ts:73`) — but Better Auth returns no `role` field (not in `additionalFields`), so the client role hint **always defaults to CUSTOMER** until `getSessionUserAction` reloads roles server-side. The client role is a display hint, not authoritative.

`passwords.ts:19-24` exposes argon2id (primary) + bcryptjs cost-12 (fallback) hashing, but this module is **only used by the legacy `AuthService` class**; the live Better Auth path hashes internally, and the seed imports a different hasher (`@better-auth/utils/password`, `seed.ts:5`). Three hash paths coexist.

`validation.ts:9` sets `PASSWORD_MIN_LENGTH = 8`; `:31-37` enforces length only — no complexity, breach-list, rotation, or history. No server-side password policy in `betterAuth.ts:24-55`.

### 1.2 Prisma identity & role models — `prisma/schema.prisma`

**Enums touching identity:**
- `UserRoleType { CUSTOMER RESELLER ADMIN STAFF }` (`schema.prisma:20-25`) — **vestigial**: declared in the initial migration but referenced by **no field** anywhere in the schema. `STAFF` is never used; the app's `MANAGER` is not in this enum at all.
- `UserStatus { ACTIVE INACTIVE SUSPENDED }` (`schema.prisma:27-31`).
- `ResellerStatus { PENDING ACTIVE SUSPENDED REJECTED }` (`schema.prisma:111-116`).

**User** (`schema.prisma:211-240`) has **no scalar role column**. Roles are expressed only through the `roles UserRole[]` relation. Fields: `email?`, `phone` (unique), `emailVerified` (default false, informational), `status UserStatus`, `avatarUrl` + `image` (the latter unused). No `lastLoginAt`, no `failedLoginAttempts`, no `lockedUntil`, no 2FA fields, no soft-delete.

**RBAC tables** (`schema.prisma:288-330`):
```prisma
model Role {            // 288-297
  id          String   @id @default(cuid())
  name        String   @unique          // ← free-form string, NOT the enum
  description String?
  users       UserRole[]
  permissions RolePermission[]
}
model Permission {      // 299-307
  id          String   @id @default(cuid())
  key         String   @unique
  description String?
  roles RolePermission[]
}
model UserRole {        // 309-319   (join User ↔ Role)
  userId String; roleId String; assignedAt DateTime @default(now())
  @@id([userId, roleId])
}
model RolePermission {  // 321-330   (join Role ↔ Permission)
  roleId String; permissionId String
  @@id([roleId, permissionId])
}
```

**Session** (`schema.prisma:250-260`): `token @unique`, `userId`, `expiresAt`, `ipAddress?`, `userAgent?`. No `activeOrganizationId`, no `impersonatedBy`, no revocation reason.

**Critical facts about the role store:**
- Roles are stored as **plain strings in `Role.name`** (`schema.prisma:290`), linked via `UserRole`. The seeded names are `"SUPER_ADMIN"`, `"ADMIN"`, `"RESELLER"`, `"CUSTOMER"` (`seed.ts:14-36`).
- The DB enum `UserRoleType` is **never referenced by a column** — it's dead type machinery.
- `Permission`/`RolePermission` tables are **never seeded and never queried** (grep for `permission.upsert`/`permission.create` and `rolePermission.*` returns zero hits in app code). They are dead schema today.
- There are **four divergent `UserRole`/`Role` TypeScript unions** across the codebase: `serverAuth.ts` (Prisma enum), `permissions.ts:1` (`ADMIN|RESELLER|CUSTOMER|STAFF` — no SUPER_ADMIN/MANAGER), `lib/admin/rbac.ts:5-6` (`SUPER_ADMIN|ADMIN|MANAGER|RESELLER|CUSTOMER`), and `lib/admin/store/types.ts:17` (matches rbac). None is canonical.

**Reseller** (`schema.prisma:764-813`): `status ResellerStatus @default(PENDING)` (`:772`) **plus** a parallel `verificationStatus String? @default("PENDING")` (`:773`) — a plain string duplicating the enum's PENDING. `tier String? @default("BRONZE")` (`:776`) while `AuthService.ts:114,258` sets `tier: "STARTER"`. `approvedBy String?` (`:787`) exists but is not consistently populated.

### 1.3 RBAC helpers & enforcement

**`src/lib/admin/rbac.ts:1-78`** — defines the canonical role list and a hierarchy that **is not enforced**:
```ts
export const ROLE_VALUES = ["SUPER_ADMIN","ADMIN","MANAGER","RESELLER","CUSTOMER"] as const; // :5
export const ROLE_RANK: Record<Role, number> =
  { SUPER_ADMIN:5, ADMIN:4, MANAGER:3, RESELLER:2, CUSTOMER:1 };                            // :20-26
export function hasAtLeast(role, minimum): boolean { return ROLE_RANK[role] >= ROLE_RANK[minimum]; } // :33-35
```
`hasAtLeast` and `ROLE_RANK` are **never called in production code** (grep confirms). `resolveAdminRole` (`:42-55`) and coarse `canManageOrders`/`canDeleteOrder` helpers exist but only the former is used (by the client `AdminGuard`).

**`src/lib/auth/serverAuth.ts:1-171`** — the real enforcement layer:
```ts
export const getCurrentUserRolesAndPermissions = cache(   // :89-122  per-request React cache()
  async (userId): Promise<{ roles: string[]; permissions: string[] }> => {
    const userRoles = await prisma.userRole.findMany({
      where: { userId },
      include: { role: { include: { permissions: { include: { permission: true } } } } },
    });
    const roles = userRoles.map((ur) => ur.role.name);     // :104
    // ...collects permission keys into a Set               // :105-115
  });

export async function requireRole(allowedRoles): Promise<AuthenticatedUser> {  // :128-146
  const identity = await requireAuth();
  const { roles, permissions } = await getCurrentUserRolesAndPermissions(identity.id);
  const targets = (Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]).map(String);
  const hasRole = roles.some((r) => targets.includes(r));          // :135  ← literal membership
  if (!hasRole) throw new AuthorizationError(`FORBIDDEN: Required role [...] not assigned`);
  return { ...identity, roles, permissions };
}

export async function requirePermission(requiredPermissions) { ... } // :152-170  ← ZERO call sites
```
**Resolution model:** `requireAuth` validates the Better Auth session (DB read); `getCurrentUserRolesAndPermissions` runs **one** Prisma join (`UserRole → Role → RolePermission → Permission`) per request (deduped by React `cache()`); `requireRole` does literal string membership. **No hierarchy is applied at this layer** — it is an exact allowlist. Permissions are loaded onto the `AuthenticatedUser` DTO but **nothing consumes them**.

**`src/lib/auth/permissions.ts:1-60`** — a *second*, parallel permission system keyed on a single-string role (`ADMIN|RESELLER|CUSTOMER|STAFF`, no SUPER_ADMIN/MANAGER). Helpers `canApproveDeposits`, `canApproveWithdrawals`, `canManageUsers` all reduce to `isAdmin(user)` (`:15-17`). **Zero production callers** (test-only). A developer reading this file would conclude SUPER_ADMIN is not a recognized role.

**Supporting files:** `lib/admin/access.ts:1-14` (`isAdminUser`), `lib/auth/resellerRoles.ts:1-11` (`isResellerVisibleRole`), `lib/auth/resellerAccess.ts` (client hook), `components/admin/useAdminRole.ts` (client hook).

### 1.4 Middleware — `src/middleware.ts:1-78`

**Cookie-presence-only.** Reads `better-auth.session_token` (or `__Secure-` variant); if absent → redirect to `/login`. It does **not** verify the token signature, **not** check role, **not** hit the DB. Any logged-in user (customer included) passes the middleware; role rejection happens later at the layout/action.

Matcher (`:67-77`): `/admin`, `/admin/:path*`, `/api/admin/:path*`, `/reseller`, `/reseller/:path*`, `/profile/:path*`, `/login`, `/register`. Two of these match **routes that do not exist**: `/profile/:path*` (no `app/profile/` directory) and `/api/admin/:path*` (only `/api/auth/[...all]` and `/api/version` exist). Dead protection.

### 1.5 Layout-level guards

- **Admin** (`src/app/admin/layout.tsx:14-34`): `requireRole(["ADMIN","SUPER_ADMIN","MANAGER"])` (`:19`); on any error → `redirect("/login?redirectTo=/admin")` (`:21`). The `catch` collapses `AuthenticationError` and `AuthorizationError`, so an authenticated CUSTOMER hitting `/admin` bounces to `/login` then back, until the client `AdminGuard` (`AdminGuard.tsx:16-63`) finally renders an access-denied panel.
- **Reseller** (`src/app/reseller/page.tsx:11-21`): `requireRole(["ADMIN","SUPER_ADMIN","RESELLER"])` (`:13`) in the **page**, not a layout (there is no `reseller/layout.tsx`). A PENDING/SUSPENDED reseller can still *render* the dashboard; activation is enforced only inside actions.
- **Customer:** **no layout guard**. No `/profile` route exists at all. Identity is enforced per-action via `tryGetAuthenticatedUser()`.
- **Root layout** (`src/app/layout.tsx:27-51`): no gate; calls `tryGetAuthenticatedUser()` only to seed `AuthProvider`.

### 1.6 Server actions — authorization pattern

The dominant pattern, applied to ~45 mutating admin actions:
```ts
const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
```
Representative headers:

| Action | File:line | Guard |
|---|---|---|
| `getAdminUsersAction` / `updateAdminUserAction` / `setUserStatusAction` | `userActions.ts:47,118,159` | `["ADMIN","SUPER_ADMIN"]` |
| `createAdminResellerAction` / `toggleResellerStatusAction` | `resellerAdminActions.ts:247,518` | `["ADMIN","SUPER_ADMIN"]` |
| `createAdminCouponAction` / `updateAdminCouponAction` / `toggle` / `delete` | `couponActions.ts:85,119,154,178` | `["ADMIN","SUPER_ADMIN"]` |
| `addWalletBalanceAction` (manual wallet credit) | `financeActions.ts:411` | `["ADMIN","SUPER_ADMIN"]` |
| `approveWithdrawalAction` / `rejectWithdrawalAction` | `financeActions.ts:253,350` | `["ADMIN","SUPER_ADMIN"]` |
| `verifyOrderDepositProofAction` | `orderActions.ts:440` | `["ADMIN","SUPER_ADMIN"]` |
| `updateDeliveryChargesAction` / `updateResellerDepositSettingAction` / `updateResellerProfitClearanceSettingAction` | `settingsActions.ts:41,93,137` | `["ADMIN","SUPER_ADMIN"]` |
| `createResellerOrderAction` / `requestResellerWithdrawalAction` (self-service) | `reseller/orderActions.ts:123,388` | `["RESELLER","ADMIN","SUPER_ADMIN"]` |
| Admin notification actions (mark-read) | `notificationActions.ts:22,47,63` | `["ADMIN","SUPER_ADMIN","MANAGER"]` ← **only MANAGER admissions** |
| `getAdminOrdersAction` | `orderActions.ts:96` | `["ADMIN","SUPER_ADMIN","RESELLER","CUSTOMER"]` (scopes by role afterward) |
| Storefront catalog reads | `storefront/catalogActions.ts` | **no auth** (public) |
| `submitStorefrontOrderAction` | `checkoutActions.ts:95` | `tryGetAuthenticatedUser()` (guest-allowed) |
| `completeResellerRegistrationAction` | `sessionActions.ts:52` | `requireAuth()` only (self-grants RESELLER, PENDING) |

**What no action can do today:**
- No action creates an ADMIN, MANAGER, or SUPER_ADMIN, or grants/revokes any role other than RESELLER. `updateAdminUserAction` (`userActions.ts:114-147`) edits only `name`/`email`/`phone`. `setUserStatusAction` (`:154-185`) only flips ACTIVE/SUSPENDED.
- No `requireRole(["SUPER_ADMIN"])`-only guard exists anywhere (grep: zero). SUPER_ADMIN has **no unique authority**.

### 1.7 Route inventory by tier

- **Admin** (`app/admin/*`, 23 pages, single `layout.tsx`): dashboard, brands, categories, coupons, courier, customers, homepage (+`[sectionId]`), media, notifications, orders, products (+`new`, `[id]`, `[id]/edit`), reports, resellers, reviews, settings (+`delivery`, `resellers`), wallets, withdrawals. **No per-route permission gate beyond the layout.** Each page relies on its server actions re-checking `["ADMIN","SUPER_ADMIN"]` — so MANAGER would pass the layout then hit AuthorizationError on every action.
- **Reseller** (`app/reseller/*`): single route `/reseller`.
- **Customer-facing**: `/`, `/about`, `/become-a-reseller`, `/blog`, `/cart`, `/checkout`, `/contact`, `/pricing`, `/privacy`, `/terms`, `/wishlist`, `/products`, `/categories`. No page/layout auth guard; identity enforced per-action.
- **API**: only `api/auth/[...all]` (Better Auth) and `api/version` (read-only). No `/api/admin/*`.

### 1.8 Current limitations (consolidated, with evidence)

**RBAC model & provisioning**
- `requirePermission` defined but never called (`serverAuth.ts:152-170`); `Permission`/`RolePermission` tables dead.
- `Permission` table never seeded (grep: zero `permission.create`/`upsert`).
- `MANAGER` referenced in code (`rbac.ts`, `access.ts`, `admin/layout.tsx:19`, `notificationActions.ts:22,47,63`) but never seeded (`seed.ts:14-36`) and **unprovisionable** through the app.
- `SUPER_ADMIN` has no special authority; `ROLE_RANK`/`hasAtLeast` (`rbac.ts:20-35`) unused.
- `STAFF` (enum) and `MANAGER` (app) disagree; the enum, the `Role.name` strings, and the four TS unions all disagree.

**Provisioning / role escalation**
- No admin can create another admin/manager/super-admin. No `createUserAction`, `assignRoleAction`, or role-mutation action exists. `updateAdminUserAction` edits profile fields only.
- A user **can** self-assign RESELLER via `completeResellerRegistrationAction` (`sessionActions.ts:50-77`), gated only by `requireAuth()`. Status PENDING blocks transactions but the role string is held, so `requireRole(["RESELLER",...])` actions admit them.

**Enforcement gaps**
- Middleware is cookie-presence-only (`middleware.ts:21-26`); matches phantom `/profile/*` and `/api/admin/*` routes.
- Reseller activation check is only in the action layer, never the view layer (`orderActions.ts:136`, `profileActions.ts:115`).
- `AdminLayout` collapses auth vs authorization failures (`admin/layout.tsx:18-22`).
- No per-route permission gates on admin sub-pages; latent broken-UI for a hypothetical MANAGER.
- Two divergent permission-helper systems (`permissions.ts` vs `rbac.ts`); only `rbac.ts` is wired in.

**Verification / session**
- Email verification never gates login (`betterAuth.ts:56-59`).
- No secondary storage / session revocation list. Suspension deletes sessions (`AuthService.suspendUser`), but the 5-min cookie cache (`betterAuth.ts:103-106`) can extend the window.

---

## 2. Strengths (preserve these)

1. **Consistent server-side role enforcement.** ~45 mutating actions call `requireRole(...)`. Authorization is not client-trusted.
2. **IDOR-safe query scoping.** `getAdminOrdersAction` (`orderActions.ts:88-104`) force-scopes non-admin callers to `userId`/`resellerId`, ignoring client filters; reseller self-service uses `where: { userId: user.id }` (`profileActions.ts:108`). Notification mark-read is scoped by `userId` (`notificationActions.ts:48-51`).
3. **Append-only wallet ledger.** `WalletTransaction` is the source of truth; `Wallet` balances are projected, not authoritative (`WalletProjectionService`).
4. **Race-safe money transitions.** Withdrawal approve/reject use conditional `updateMany({ where: { id, status: "Pending" } })` claims (`financeActions.ts:281-289`, `:361-369`).
5. **Server-side price re-resolution.** Reseller order actions discard client-supplied `unitCost`/`minSellingPrice` and re-read from DB (`orderActions.ts:155-194`) — a strong integrity control that prevents profit inflation.
6. **Reseller activation enforced in every reseller action** (`status !== "ACTIVE"` → reject).
7. **AuditLog model + `AuditLogService` exist** and are used pervasively on catalog, finance, coupon, settings, and lifecycle writes (29 call sites inventoried in the audit-logging audit).
8. **Hardened `trustedOrigins`** — does not trust `x-forwarded-host` (`betterAuth.ts:16-20`).
9. **Argon2id password hashing** path available (`passwords.ts:19-24`).

---

## 3. Missing Pieces

### 3.1 RBAC model & provisioning
- **No admin provisioning path.** No server action creates ADMIN/MANAGER/SUPER_ADMIN. No role-change action at all. `updateAdminUserAction` edits only name/email/phone.
- **No hierarchy enforcement.** An ADMIN can suspend a SUPER_ADMIN (`setUserStatusAction` has no `resolveAdminRole`/`hasAtLeast` comparison on the target — `userActions.ts:154-185`). No self-protection, no last-admin guard.
- **`MANAGER` unprovisionable**; `SUPER_ADMIN ≡ ADMIN` in every guard.
- **Fine-grained permissions are dead** — `Permission`/`RolePermission` never seeded, `requirePermission` never called. No canonical permission list exists.
- **Four divergent role-type definitions** — enum vs `Role.name` strings vs three TS unions; no single source of truth.

### 3.2 Separation of duties (money)
- **No `approver ≠ requester`** on withdrawals, refunds, or wallet credits. The reseller-side withdrawal-request guard admits ADMIN/SUPER_ADMIN (`orderActions.ts:388`), so an admin could request and then self-approve.
- **No capability split by role.** Every money action is `["ADMIN","SUPER_ADMIN"]`; MANAGER (if provisioned) would be excluded, but there is no positive definition of "operations-only" vs "financial" authority.
- **Single-admin manual wallet credit** (`addWalletBalanceAction`, `financeActions.ts:411`) — no second approver.
- The legacy SoD predicates (`canApproveDeposits`, `canApproveWithdrawals` in `permissions.ts:32-49`) exist but are **dead code** — never wired into any action.

### 3.3 Account security
- **No `changePassword` for any logged-in user** — `AuthClient` interface has no method (`authClient.ts:14-22`); Better Auth's `changePassword` never called (grep: zero).
- **No session self-management** — no "log out everywhere", no session list/revoke (grep for `revokeAllSessions`/`listSessions`: zero). Only bulk revocation is `AuthService.suspendUser` (`AuthService.ts:195-224`).
- **No login lockout/throttling** — `AUTH_LOGIN_FAILED` declared (`eventBus.ts:17,30`) but never published; no `rateLimit` in Better Auth.
- **No 2FA/MFA** — no plugin loaded; grep for `twoFactor`/`mfa`/`passkey`: no auth usage.
- **Suspended reseller keeps a live login** — `toggleResellerStatusAction` (`resellerAdminActions.ts:518-559`) flips only `Reseller.status`, not `User.status` or sessions. Compare `setUserStatusAction` (`userActions.ts:168`) which does both.
- **Password policy length-only** (`validation.ts:9`, no server-side enforcement beyond Better Auth default).
- **Cookie/session lifetime mismatch** — `setSessionCookieAction` sets `maxAge: 30 days` (`sessionActions.ts:42`) while Better Auth `session.expiresIn` is 7 days (`betterAuth.ts:101`).
- **No admin-tier hardening** — admin logins face the same (lack of) controls as customers.

### 3.4 Audit logging
- **Unlogged sensitive events:** login/logout/failed-login, registration (customer + reseller), role assignment/change, admin creation, permission grant/revoke, password change/reset completion, email verification, session revocation, `AuthService.approveReseller` live-DB branch (`AuthService.ts:134-169`).
- **`ipAddress` never captured** by any call site; **`userAgent` cannot be captured** (not a field on `LogActionInput`, `AuditLogService.ts:4-11`).
- **No before/after diff** — `details` holds only `{ remarks }` (or `{ remarks, amount, paymentMethod }` for some finance writes). A rogue price edit is indistinguishable from a typo fix.
- **Fire-and-forget writes** — several `logAction` calls are not awaited (`orderService.ts:355`, `DepositService.ts:84`, parts of `AuthService`), so a logging failure is silently swallowed.
- **No viewer** — `AuditLogService.getLogs` has zero callers; `PrismaAuditLogRepository` never instantiated; no `/admin/logs` route; no nav entry.
- **Mutable, non-tamper-evident** — `AuditLog` is a plain table; `PrismaAuditLogRepository` exposes working `update`/`delete` (`admin.ts:89,100`) guarded only by a comment. No hash chain, no retention policy, no cron cleanup.

---

## 4. Risks (prioritized)

| # | Risk | Likelihood | Impact | Evidence |
|---|---|---|---|---|
| R1 | **Single-admin payout fraud.** One ADMIN sets price, places/advances order, approves withdrawal. No SoD, no maker-checker. | Medium | 🔴 Critical (direct financial loss) | `catalogActions.ts:473`, `orderActions.ts:163`, `financeActions.ts:253` — all `["ADMIN","SUPER_ADMIN"]`; no `approver ≠ requester` |
| R2 | **Invisible privilege escalation.** Role changes only possible via DB, which is unlogged; `Permission`/`RolePermission` tables dead. | Medium | 🔴 Critical | No role-change action; `AuthService.ts:134-169` (live path) emits no audit |
| R3 | **Admin account takeover.** No 2FA, no lockout, unthrottled login. | High | 🔴 Critical | `betterAuth.ts` has no `rateLimit`; `AUTH_LOGIN_FAILED` never published (`eventBus.ts:17`) |
| R4 | **Last-admin / self-lockout.** An ADMIN can suspend a SUPER_ADMIN or the last active admin. | Low-Medium | 🔴 Critical (operational lockout) | `setUserStatusAction` (`userActions.ts:154-185`) — no target-role/self/last-admin check |
| R5 | **Suspended-reseller live session.** Reseller stays logged in after suspension; can view dashboard, attempt actions. | High | 🟠 High (data exposure, confusion) | `toggleResellerStatusAction` (`resellerAdminActions.ts:518-559`) doesn't touch `User.status`/sessions |
| R6 | **Non-repudiation gap.** No IP/UA/diff captured; mutable audit table; no viewer. Forensics impossible after an incident. | High | 🟠 High | `AuditLogService.ts:4-11`, `prisma/admin.ts:89,100`; no `/admin/logs` |
| R7 | **MANAGER "broken UI" if provisioned.** Passes layout gate, fails every non-notification action → empty tables, error toasts. | Latent | 🟠 High (when MANAGER ships) | `admin/layout.tsx:19` admits MANAGER; all other actions are `["ADMIN","SUPER_ADMIN"]` |
| R8 | **Account enumeration / credential stuffing.** Unthrottled auth endpoints; reset returns generic `{ok:true}` (good) but no lockout. | High | 🟠 High | `betterAuth.ts` no `rateLimit` |
| R9 | **Phantom middleware protection.** `/profile/*` and `/api/admin/*` matchers protect non-existent routes; real gaps (no `/profile`) invisible. | Low | 🟡 Medium | `middleware.ts:71,74` |
| R10 | **Role-taxonomy drift.** Enum vs strings vs TS unions disagree; future code may check the wrong vocabulary. | Medium | 🟡 Medium | `schema.prisma:20-25`, `rbac.ts:5`, `permissions.ts:1`, `store/types.ts:17` |

---

## 5. Recommended Architecture

> The three design choices below (RBAC model, money authority, admin hardening) are the ones I defaulted in the absence of a steer. Alternatives are in §8.

### 5.1 RBAC model — **Hybrid (recommended)**

Keep `requireRole` + a fixed `ROLE_RANK` hierarchy as the **everyday gate** (cheap, readable, already pervasive), and **activate the dormant `Permission` keys selectively** only where granularity actually matters — money and identity. This avoids a big-bang rewrite while delivering the controls Phase 2C needs.

```ts
// everyday: role hierarchy (unchanged call shape)
await requireRole(["ADMIN", "SUPER_ADMIN"]);
if (!hasAtLeast(actor, "MANAGER")) throw new AuthorizationError("INSUFFICIENT_RANK");

// money & identity: permission key + separation-of-duties
await requirePermission("withdrawal.approve");
if (request.requesterId === actor.id) throw new AuthorizationError("SELF_APPROVAL_FORBIDDEN");
```

**To activate:** seed a small, curated `Permission` set (e.g. `withdrawal.approve`, `refund.issue`, `wallet.adjust`, `role.assign`, `permission.grant`, `settings.financial.update`, `pricing.update`), grant them via `RolePermission` to the appropriate roles, and add a `requirePermission` header to the corresponding actions. `requireRole` continues to gate everything else.

**Hierarchy enforcement:** make `hasAtLeast` (or a new `requireRankAtLeast`) the standard guard before any cross-user admin operation, so a lower-ranked admin cannot act on a higher-ranked one (see 5.3).

### 5.2 Role hierarchy & responsibilities

| Role | Rank | Responsibilities | Permitted scopes | Forbidden scopes | Approval authority | Audit requirements |
|---|---|---|---|---|---|---|
| **SUPER_ADMIN** | 5 | System ownership; RBAC stewardship; break-glass recovery. | Everything ADMIN has, **plus**: role/permission management, admin/manager provisioning & removal, financial settings override, audit-log viewer, 2FA enforcement policy. | (none — but cannot remove self / last super-admin; all actions audit-logged) | Sole approver for role changes, permission grants, admin creation/removal. | Every privileged action logged with actor, target, before/after, IP, UA. |
| **ADMIN** | 4 | Day-to-day operations + financial actions. | Catalog, orders, customers, resellers (approve/suspend), coupons, **wallets, withdrawals, refunds, pricing, delivery/deposit/clearance settings**, reports. | Role/permission management, admin/manager creation, audit-log tampering, removing super-admins. | Approves withdrawals/refunds **subject to maker-checker** (not self-approvable). | All financial + lifecycle actions logged. |
| **MANAGER** | 3 | Operations only — **no money authority.** | Catalog (incl. pricing — see note), orders (status, notes), customers (view/suspend), reviews (moderate), resellers (view only). | Wallets, withdrawals, refunds, deposit verification, payout config, role/permission management, system financial settings. | None on money. Can approve/reject **non-financial** items (e.g. reviews). | Operations actions logged. |
| **RESELLER** | 2 | Sell via attribution; manage own store profile. | Own dashboard, own orders (create, view), own wallet (view, request withdrawal), own profile (if ACTIVE). | Any other reseller's data, any admin area, pricing, catalog edits. | N/A (may *request* withdrawals; cannot approve). | Order creation, withdrawal requests, deposit-proof submission logged. |
| **CUSTOMER** | 1 | Buy; self-service. | Own orders (view — once built), own profile, cart, wishlist, checkout, reviews (once built). | Any other user's data, any admin/reseller area. | N/A | Registration, order placement logged. |

> **Note on pricing & MANAGER:** Because price is the input to reseller profit and payout, the cleanest split is **pricing = ADMIN+ only** (a financial lever), and MANAGER handles catalog *availability/inventory* but not price/cost/MSP/resellerPrice. If operations need MANAGER to edit inventory only, scope the edit form by field, not by model.

### 5.3 Approval & lifecycle flows

**Existing — keep:** Reseller `PENDING → ACTIVE → SUSPENDED → REJECTED` via `toggleResellerStatusAction` (`resellerAdminActions.ts:518`), wallet auto-provisioned on ACTIVE, `approvedBy` recorded on `Reseller`.

**New — recommended:**

1. **Admin/Manager creation (SUPER_ADMIN-only).** New server action `createStaffUserAction`:
   - Guard: `requireRole(["SUPER_ADMIN"])` + `requirePermission("role.assign")`.
   - Flow: SUPER_ADMIN invites (creates a User with a one-time setup token) → invitee completes password + **2FA enrollment** at first login → `UserRole` grant recorded.
   - Target rank must be `< SUPER_ADMIN` (cannot create a peer/superior).
   - Audit-logged with actor, target, role, IP, UA.

2. **Role promotion/demotion (SUPER_ADMIN-only).** New `changeUserRoleAction`:
   - Guard: `requireRole(["SUPER_ADMIN"])` + `requirePermission("role.assign")`.
   - Rank check: `ROLE_RANK[target] < ROLE_RANK[actor]` (cannot manage a superior; cannot manage self).
   - **Session invalidation:** delete all target `Session` rows inside the same transaction (so the role change takes effect immediately, no cookie-cache window).
   - Audit-logged with old role, new role, actor, reason.

3. **Self-suspension & last-admin guard.** `setUserStatusAction` must:
   - Refuse if `target.id === actor.id` (no self-suspend).
   - Refuse if target holds ADMIN/SUPER_ADMIN and this is the last active such account.
   - Refuse if `ROLE_RANK[target] >= ROLE_RANK[actor]` (no suspending superiors) — unless actor is SUPER_ADMIN and target is ADMIN.
   - Continue to call `AuthService.suspendUser` (revokes sessions).

4. **Reseller suspension fix.** `toggleResellerStatusAction` must additionally set `User.status = SUSPENDED` and revoke sessions (mirror `AuthService.suspendUser`), so a suspended reseller is actually logged out.

### 5.4 Super Admin design

- **Bootstrap.** Provisioned **only** by `prisma db seed` (one-time) or a documented runbook. The seed's known passwords (audit Part 2) must be removed/rotated before production. There is no in-app "create the first super-admin" path — and there should not be one; bootstrap is a deployment step.
- **Creation/Removal.** SUPER_ADMIN-only (`requirePermission("role.assign")`), with constraints:
  - Cannot remove your own SUPER_ADMIN role.
  - Cannot remove the last SUPER_ADMIN (DB-level count check inside the transaction).
  - Removal = revoke `UserRole(SUPER_ADMIN)` + revoke all sessions + (optionally) set `User.status = INACTIVE`.
  - Granting SUPER_ADMIN to an existing user requires that user to have **2FA enabled** (reject otherwise).
- **Manager management.** SUPER_ADMIN creates/promotes/demotes MANAGER via `changeUserRoleAction`; MANAGER is the only admin-tier role an ADMIN **cannot** create (ADMIN has no `role.assign` permission).
- **Reseller management.** Unchanged operationally (ADMIN/SUPER_ADMIN approve/suspend); the only change is the **suspension session-revocation fix** (5.3.4).
- **Customer management.** Unchanged (ADMIN/SUPER_ADMIN suspend/reactivate), with the last-admin/self/rank guards (5.3.3).
- **System settings control.** Financial settings (delivery charges, deposit default, profit-clearance, **future**: payout config, gateway credentials) move to `requirePermission("settings.financial.update")` → ADMIN+ (SUPER_ADMIN for gateway credentials). Non-financial settings (store identity, CMS) can stay ADMIN+.
- **Break-glass (recommended).** A documented, env-token-gated recovery path for the "all super-admins locked out" scenario: a one-time `SUPER_ADMIN_BOOTSTRAP_TOKEN` env var that, when present and matched, allows a single SUPER_ADMIN re-grant — rate-limited, IP-restricted, and **fully audit-logged** with a distinct `BREAK_GLASS_USED` action. Disabled in normal operation (env unset).

### 5.5 Financial authority separation — **Layered + maker-checker (recommended)**

**Capability × role matrix (target state):**

| Capability | MANAGER | ADMIN | SUPER_ADMIN | SoD rule |
|---|---|---|---|---|
| View wallets / transactions | ❌ | ✅ | ✅ | — |
| Manual wallet credit/debit (`wallet.adjust`) | ❌ | ✅ | ✅ | Maker-checker (2nd admin confirms) |
| Request withdrawal (reseller path) | n/a | ✅* | ✅* | *Admin-requested payouts cannot be self-approved |
| Approve/reject withdrawal (`withdrawal.approve`) | ❌ | ✅ | ✅ | **`approver.id !== requester.id`** |
| Verify deposit proof | ❌ | ✅ | ✅ | — |
| Configure deposit default / clearance | ❌ | ✅ | ✅ | Audit + diff |
| Edit price / cost / MSP / resellerPrice (`pricing.update`) | ❌ | ✅ | ✅ | Audit + before/after |
| Coupon CRUD | ❌ | ✅ | ✅ | Audit |
| Issue refund (`refund.issue`) | ❌ | ✅ | ✅ | Maker-checker if amount > threshold |
| Mark order REFUNDED | ❌ | ✅ | ✅ | Linked to `refund.issue` |
| Edit financial system settings (`settings.financial.update`) | ❌ | ✅ | ✅ (gateway creds: SUPER_ADMIN only) | Audit + diff |
| Configure payout gateway credentials | ❌ | ❌ | ✅ | Secret store; never logged in cleartext |

**Maker-checker implementation pattern:**
```ts
// withdrawal approval
const actor = await requirePermission("withdrawal.approve");   // ADMIN+ with permission
const req = await prisma.withdrawalRequest.findUniqueOrThrow({ where: { id } });
if (req.requesterId === actor.id) {
  throw new AuthorizationError("SELF_APPROVAL_FORBIDDEN");
}
// ... existing race-safe conditional updateMany + ledger write + audit (in tx)
```
Apply the same `requesterId !== actor.id` rule to refunds and manual wallet credits above a threshold. For high-value payouts, require a **second** admin's confirmation (two `WithdrawalApproval` rows) — optional hardening for later.

### 5.6 Account security — per role

| Capability | SUPER_ADMIN | ADMIN | MANAGER | RESELLER | CUSTOMER |
|---|---|---|---|---|---|
| Change own password (logged-in) | **Required** | **Required** | **Required** | **Required** | **Required** |
| Reset password (forgot flow) | ✅ | ✅ | ✅ | ✅ | ✅ |
| **2FA (TOTP)** | **Mandatory** | **Mandatory** | **Mandatory** | Recommended | Optional |
| View own sessions | ✅ | ✅ | ✅ | ✅ | ✅ |
| Revoke own other sessions / "log out everywhere" | ✅ | ✅ | ✅ | ✅ | ✅ |
| Login lockout/throttle | Stricter (5 attempts / 15m) | Stricter | Stricter | Standard (10 / 15m) | Standard |
| Session invalidation on role change | ✅ | ✅ | ✅ | ✅ | ✅ |
| Session invalidation on suspension | ✅ | ✅ | ✅ | ✅ (currently **broken** — see 5.3.4) | ✅ |
| Require email verification to hold role | ✅ | ✅ | ✅ | — | — |

**Concrete fixes this phase:**
- Add a `changePassword` action + UI for all logged-in users (wraps Better Auth's `changePassword`); require current password; audit-log.
- Fix `toggleResellerStatusAction` to set `User.status` + revoke sessions (5.3.4).
- Add login throttling/lockout: publish `AUTH_LOGIN_FAILED`, increment `failedLoginAttempts`, set `lockedUntil`; reset on success; lockout thresholds per role tier.
- Add 2FA (TOTP) via a Better Auth plugin or custom flow; **mandatory** for admin-tier before the role can be exercised (gate at login, not just at enrollment).
- Add "log out everywhere" (revoke all own sessions except current).
- Invalidate sessions on any role change (5.3.2) and on password change.
- Resolve the cookie/session lifetime mismatch (`sessionActions.ts:42` 30 days vs `betterAuth.ts:101` 7 days) and set `secure: true` on the cookie in production.

### 5.7 Audit logging — target state

**Mandatory-audit actions (must be logged, actor + target + before/after + IP + UA):**

| Category | Actions |
|---|---|
| **Auth** | login success, login failure, logout, failed-login threshold reached, lockout, password change, password reset (request + completion), email verification, 2FA enable/disable |
| **Identity/RBAC** | registration (customer + reseller), role assigned/changed/removed, permission granted/revoked, admin/manager created, user suspended/reactivated, session revoked (admin-forced or self) |
| **Reseller lifecycle** | approve, suspend, reject, reactivate, deposit-override change, tier change |
| **Financial** | withdrawal requested/approved/rejected/processed, deposit proof submitted/verified/rejected, manual wallet credit/debit, refund issued, reseller profit released/reversed, settlement executed |
| **Pricing/Catalog (value-affecting)** | product price/cost/MSP/resellerPrice change, coupon create/update/delete/activate/deactivate |
| **Settings** | delivery charges, default deposit, profit-clearance, gateway credentials, store identity/CMS |
| **Break-glass** | any use of the SUPER_ADMIN_BOOTSTRAP_TOKEN |

**Quality bar (closing the forensics gap):**
- **Capture `ipAddress` + `userAgent`** — read `headers()` in the action layer, pass to `AuditLogService.logAction`. Extend `LogActionInput` (`AuditLogService.ts:4-11`) with `userAgent` and a structured `details` object.
- **Before/after diff** — for price/role/permission/settings/wallet writes, capture prior values in `details: { before, after }`. Fetch-before-update inside the same transaction.
- **Await inside the transaction** — for writes that already use `prisma.$transaction` (finance/reseller/catalog), move the `auditLog.create` into the `tx` (some already do — `financeActions.ts:314`, `resellerAdminActions.ts:360`); eliminate fire-and-forget `logAction` calls (`orderService.ts:355`, etc.).
- **Append-only at the DB** — remove `update`/`delete` from `PrismaAuditLogRepository` (`admin.ts:89,100`) or add a PG rule/trigger blocking `UPDATE`/`DELETE`; no app-level mutators.
- **Viewer** — add `/admin/logs` (ADMIN+ read; SUPER_ADMIN-only for break-glass entries), with filters by actor, action, target, date range. Add a `getAuditLogsAction` (paged) calling a repository (not the dead `getLogs`).
- **Retention** — define a policy (e.g. 12 months hot, archive after); add a cron (vercel cron / `/api/cron/audit-retention`) once the viewer lands.

---

## 6. Database Impact (described, not created)

> No migrations are created by this review. Below is the schema delta the recommendations *imply*, for sizing only.

**Activate (no structural change — tables exist):**
- Seed rows in `Permission` for the curated keys (`withdrawal.approve`, `refund.issue`, `wallet.adjust`, `role.assign`, `permission.grant`, `settings.financial.update`, `pricing.update`, …).
- Seed `RolePermission` grants mapping those keys to ADMIN/SUPER_ADMIN as per §5.5.
- Seed the `MANAGER` `Role` row (and decide whether to keep or drop the `STAFF` enum value).

**New columns / models (recommend, require migration):**
- `User.twoFactorEnabled Boolean @default(false)`, `User.twoFactorSecret String?` (encrypted at rest), optionally `User.requireTwoFactor Boolean` for per-user enforcement.
- `User.lastLoginAt DateTime?`, `User.failedLoginAttempts Int @default(0)`, `User.lockedUntil DateTime?`, `User.passwordChangedAt DateTime?`.
- `AuditLog` enrichment: `actorRoleId String?`, `before Json?`, `after Json?`; consider making `action`/`entityType` an enum or controlled vocabulary (currently free-text, taxonomy by convention only).
- `Session.revocationReason String?` (optional, for forensics).
- `WithdrawalRequest.approverId String?` already conceptually captured via `processedBy` — **add an explicit constraint path** (enforced in app logic, not DB) for `approverId !== requesterId`.

**Reconcile / clean up (strongly recommend):**
- **Single source of truth for roles.** Pick one: either (a) drop the `UserRoleType` enum and use `Role.name` strings with the TS union in `rbac.ts` as canonical, or (b) make `Role.name` a foreign key to the enum and add SUPER_ADMIN/MANAGER to the enum. Today's four-way split is a latent bug.
- **Reconcile duplicate withdrawal models.** `WithdrawalRequest` (`schema.prisma:855`) vs `Withdrawal` (`:875`) overlap; pick one as the live entity.
- **Reconcile duplicate status fields on Reseller.** `status ResellerStatus` + `verificationStatus String?` — collapse to one.
- **`DepositRequest` model** (`schema.prisma:815`) — either wire it into the live flow or remove it (currently dead except for an in-memory mock).
- **`Reseller.tier` default** — align schema (`BRONZE`), `AuthService` (`STARTER`), and public pricing (`Starter/Premium/Business Pro`).
- **Dead permission layer** — once `requirePermission` is activated, delete `src/lib/auth/permissions.ts` (test-only, divergent vocabulary) to remove the second source of RBAC truth.
- **Dead admin actions** — `src/lib/actions/adminActions.ts` (zero callers, routes through in-memory mock services) should be removed to avoid auditor confusion.

---

## 7. Implementation Roadmap

Each item: **Problem · Business impact · Complexity · Priority · Dependencies.**

### Phase 2C.1 — Security-critical fixes (P0)
| # | Item | Problem | Impact | Complexity | Priority | Deps |
|---|---|---|---|---|---|---|
| 2C.1.1 | **Hierarchy enforcement + last-admin/self guard** | ADMIN can suspend SUPER_ADMIN / last admin (`userActions.ts:154`) | 🔴 Lockout / privilege misuse | Low | P0 | — |
| 2C.1.2 | **Fix suspended-reseller live session** | `toggleResellerStatusAction` doesn't revoke sessions (`resellerAdminActions.ts:518`) | 🟠 Suspended reseller stays logged in | Low | P0 | — |
| 2C.1.3 | **`changePassword` for all logged-in users** | No such flow exists (grep: zero) | 🟠 Password hygiene impossible | Low-Med | P0 | — |
| 2C.1.4 | **Login lockout + rate limiting** | `AUTH_LOGIN_FAILED` never published; no `rateLimit` | 🔴 ATO / credential stuffing | Medium | P0 | `failedLoginAttempts`/`lockedUntil` cols |
| 2C.1.5 | **Cookie `secure` + lifetime reconciliation** | Not `secure`; 30d cookie vs 7d session mismatch | 🟠 Cookie theft / inconsistent expiry | Low | P0 | — |

### Phase 2C.2 — RBAC foundation (P0)
| # | Item | Problem | Impact | Complexity | Priority | Deps |
|---|---|---|---|---|---|---|
| 2C.2.1 | **Seed MANAGER + curated Permissions; grant via RolePermission** | Permission layer dead; MANAGER unprovisionable | 🔴 No fine-grained/ops-only role | Medium | P0 | Role taxonomy decision (§6) |
| 2C.2.2 | **`createStaffUserAction` (SUPER_ADMIN-only, invite+accept, 2FA-gated)** | No admin provisioning path | 🔴 Cannot staff operations safely | Medium | P0 | 2C.2.1, 2FA (2C.4.1) |
| 2C.2.3 | **`changeUserRoleAction` (SUPER_ADMIN-only, rank-checked, session-invalidating, audited)** | No role-change path; DB-only changes unlogged | 🔴 Invisible escalation | Medium | P0 | 2C.2.1 |

### Phase 2C.3 — Separation of duties (P1)
| # | Item | Problem | Impact | Complexity | Priority | Deps |
|---|---|---|---|---|---|---|
| 2C.3.1 | **Maker-checker on withdrawals (`approver ≠ requester`)** | Self-approval possible (`financeActions.ts:253`) | 🔴 Payout fraud | Low-Med | P1 | 2C.2.1 |
| 2C.3.2 | **Maker-checker on refunds + manual wallet credits** | Single-admin money-out (`financeActions.ts:411`) | 🔴 Embezzlement risk | Medium | P1 | 2C.2.1 |
| 2C.3.3 | **Re-scope action gates by capability matrix (MANAGER no-money; pricing = ADMIN+)** | Every money action is `["ADMIN","SUPER_ADMIN"]`; pricing is a financial lever | 🟠 SoD / fraud surface | Medium | P1 | 2C.2.1 |

### Phase 2C.4 — Admin-tier hardening (P1)
| # | Item | Problem | Impact | Complexity | Priority | Deps |
|---|---|---|---|---|---|---|
| 2C.4.1 | **2FA (TOTP), mandatory for admin-tier** | No second factor for any role | 🔴 Admin ATO | Medium-High | P1 | `twoFactor*` cols |
| 2C.4.2 | **Session self-management (list + revoke-all)** | No "log out everywhere" (grep: zero) | 🟠 Stale-session risk | Medium | P1 | — |
| 2C.4.3 | **Break-glass procedure (env token, rate-limited, audited)** | No recovery if all super-admins locked out | 🟠 Operational resilience | Medium | P1 | 2C.4.1 |

### Phase 2C.5 — Audit completeness (P1)
| # | Item | Problem | Impact | Complexity | Priority | Deps |
|---|---|---|---|---|---|---|
| 2C.5.1 | **Capture IP + UA; extend `LogActionInput` + `AuditLog.details`** | Never captured; forensic value zero | 🟠 Non-repudiation gap | Low-Med | P1 | — |
| 2C.5.2 | **Before/after diff for price/role/permission/settings/wallet** | `details` only `{ remarks }` | 🟠 Rogue edit ≡ typo fix | Medium | P1 | 2C.5.1 |
| 2C.5.3 | **Await-in-transaction; eliminate fire-and-forget logs** | Logging failures silently swallowed | 🟠 Audit gaps | Low | P1 | — |
| 2C.5.4 | **Mandatory-audit coverage (login/logout/failures, registration, role/permission changes, admin creation, 2FA changes, session revocation)** | Today unlogged | 🟠 Forensics | Medium | P1 | Better Auth hooks |
| 2C.5.5 | **`/admin/logs` viewer + `getAuditLogsAction`** | No viewer; `getLogs` unused | 🟠 Operators blind | Medium | P1 | 2C.5.1 |
| 2C.5.6 | **Append-only enforcement + retention policy/cron** | Mutable table; unbounded growth | 🟡 Tamper risk / bloat | Medium | P2 | 2C.5.5 |

---

## 8. Open Decisions (defaults I chose — override after reading)

These are the three forks where your direction materially changes the recommendation. I proceeded with the **Recommended** option in each; alternatives are listed so you can swap.

### 8.1 RBAC model
- ✅ **Recommended — Hybrid.** Role hierarchy for everyday gates; activate `Permission` keys selectively for money/identity. Pragmatic; evolves to full permission-keyed later.
- Alt A — **Permission-keyed RBAC.** Guard every action with `requirePermission`. Most flexible; largest change.
- Alt B — **Role hierarchy only.** Keep `requireRole`, fix MANAGER/SUPER_ADMIN provisioning + rank enforcement; don't activate `Permission`. Smallest change; no fine-grained SoD.

### 8.2 Money authority
- ✅ **Recommended — Layered + maker-checker.** MANAGER = operations-only (no money); ADMIN+ = wallets/withdrawals/refunds/pricing; SUPER_ADMIN+ = role mgmt + gateway creds; `approver ≠ requester` on payouts/refunds/credits.
- Alt A — **Hierarchy split only** (no maker-checker). Simpler; weaker SoD.
- Alt B — **Maker-checker only** (current roles, add `approver ≠ requester`). Least structural change.

### 8.3 Admin hardening
- ✅ **Recommended — 2FA + lockout + session invalidation.** 2FA mandatory to hold admin-tier role; lockout after N failures; revoke sessions on role change/suspension. Balanced baseline for a money platform.
- Alt A — **Lockout + sessions only** (defer 2FA). Lower effort.
- Alt B — **Full hardening + break-glass + IP allowlist for SUPER_ADMIN.** Strongest; most operational overhead.

---

*End of review. No code was modified, no migrations created, no commits made. This document is analysis and design recommendation only.*
