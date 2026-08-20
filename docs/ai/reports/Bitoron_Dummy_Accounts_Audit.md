# Bitoron.bd — Dummy / Admin Account Audit

**Commit:** `85bd45d`
**Mode:** READ-ONLY. No code modified, no passwords changed, no users created, no commits.

> **Disclosure policy.** This report deliberately does **not** reproduce any password, password hash, API key, SMTP password, JWT/auth secret, or encryption key. Where credentials exist in source, the report only states *"found in seed file"* (or similar) and gives the file path + line number for local inspection by someone already authorised to read the repository.

---

## 0. Executive Summary

There are **four database-loginable seeded accounts** with credentials committed in plaintext inside the tracked seed script, plus **one runtime-created shared guest sentinel** with no password. A further **42 in-memory mock accounts** exist for UI/demo/test purposes but are never persisted to the database and carry no credentials.

Three facts dominate the risk picture:

1. **All four seed credentials are committed in plaintext** at `prisma/seed.ts:49-52`, and **three of the four are re-printed in a tracked doc** (`PROJECT_STATUS.md:183-185`). Anyone with repository read access knows working admin/reseller/customer passwords.
2. **The seed script has no production guard** — it runs identically in every environment and explicitly labels itself a "production seed script" (`prisma/seed.ts:11`). Running `npx prisma db seed` against production creates (or re-creates, via upsert) the four known-password accounts.
3. **The live admin login page advertises demo emails to every unauthenticated visitor** and prints a misleading "(any password)" hint (`AdminLogin.tsx:127-131`). The hint is factually wrong — Better Auth verifies the hash normally — but it nonetheless points attackers straight at the seeded accounts.

Mitigating context: since the Phase 2C audit baseline, **legitimate in-app admin provisioning now exists** — `createAdminUserAction` (random password, email-reset gated, audit-logged) and `changeUserRoleAction` (hierarchy-checked, last-admin-guarded, session-revoking). These are the *correct* paths to grant/reset admin access and do **not** rely on the seed. The seed accounts are therefore legacy/convenience, not the only way in.

---

## 1. Methodology & Sources Checked

| Source | Location | Result |
|---|---|---|
| Primary seed | `prisma/seed.ts` | ✅ 4 accounts, plaintext passwords (read fully) |
| RBAC seed | `prisma/seedRbac.ts` | roles + permissions only, **no user accounts** |
| Other seed files | `prisma/**/*seed*` | only the two above |
| Scripts | `scripts/**` (7 files) | **no user/account creation** (catalog + coupons only) |
| Migrations | `prisma/migrations/**` (13 files) | pure DDL, **zero `INSERT` data rows** |
| Test fixtures | `**/*.test.ts`, `**/fixtures/**` | in-memory only, synthetic ids, not persisted |
| Env files | `.env.example` (tracked), `.env`, `.env.seoul-backup` (untracked) | **no admin/email/password keys**; see §5 |
| Docs | `README.md`, `CLAUDE.md`, `ZCODE.md`, `PROJECT_STATUS.md`, `docs/**`, `*.md` | one critical leak — see §6 |
| Bootstrap code | grep `defaultAdmin`/`ensureAdmin`/`firstRun`/`setupAdmin` in `src/` | none — seed is the only bootstrap |
| Admin UI | `AdminLogin.tsx`, `SettingsManager.tsx` | demo-login text surfaced — see §7 |
| New provisioning actions | `createAdminUserAction`, `changeUserRoleAction` | secure in-app paths — see §8 |

---

## 2. DB-Persisted Seed Accounts (`prisma/seed.ts`)

Created via the `seedUser()` helper (`prisma/seed.ts:25-47`), which upserts `User` + `Account` (credential provider) + `UserRole`, hashing the password with Better Auth's built-in scrypt `hashPassword` (`prisma/seed.ts:5,26`). The DB therefore stores **hashes**, not plaintext — but the plaintext is committed at the call sites.

| # | Email | Phone | Name | Role | Created from (file:line) | Password source |
|---|---|---|---|---|---|---|
| 1 | `superadmin@bitoron.bd` | `01700000001` | Super Admin | SUPER_ADMIN | `prisma/seed.ts:49` | **found in seed file** `prisma/seed.ts:49` |
| 2 | `admin@bitoron.bd` | `01700000002` | Admin User | ADMIN | `prisma/seed.ts:50` | **found in seed file** `prisma/seed.ts:50` |
| 3 | `reseller@bitoron.bd` | `01700000003` | Demo Reseller | RESELLER | `prisma/seed.ts:51` | **found in seed file** `prisma/seed.ts:51` |
| 4 | `customer@bitoron.bd` | `01700000004` | Demo Customer | CUSTOMER | `prisma/seed.ts:52` | **found in seed file** `prisma/seed.ts:52` |

**Status of plaintext:** cleartext-in-source at the four call sites; hashed before persist. Do **not** reproduce the values — inspect locally at the lines above.

**Seeded attachments for these accounts:**
- Account #3 (reseller) gets a `Reseller` profile — `storeName: "Bitoron Express Store"`, slug `bitoron-express`, status `ACTIVE` (`prisma/seed.ts:56-66`).
- Account #3 also gets a seeded `Wallet` with demo balances: `totalBalance 2500 / heldBalance 1200 / availableBalance 1300` BDT (`prisma/seed.ts:68-79`).
- Account #4 (customer) gets a seeded `SHIPPING` address (`prisma/seed.ts:254-267`).
- The reseller's phone (`01700000003`) is also used as the bKash withdrawal destination for seeded withdrawals (`prisma/seed.ts:367,393`).

**Roles NOT represented in the seed:**
- **MANAGER** — the `MANAGER` role row is seeded (`prisma/seedRbac.ts:18-24`) but **no `manager@` user is ever created**. `AdminLogin.tsx:129` nonetheless advertises `manager@bitoron.bd` as a demo login; **that login cannot succeed** (no such user exists).
- No STAFF account (the `UserRoleType` enum has STAFF, but it is unused everywhere).

**Password-hashing mechanism (informational, no values):**
- `prisma/seed.ts:5` imports `hashPassword` from `@better-auth/utils/password` (scrypt-based).
- A code comment (`prisma/seed.ts:2-4`) explains bcrypt/argon2 are deliberately avoided because they produce hashes incompatible with the auth verify path.
- Note: `argon2` and `bcryptjs` are present in `package.json:13-14` but are **not** used by the seed.

**Production guard: NONE.**
- `grep` for `NODE_ENV` / `=== "production"` across `prisma/` returns **no matches**.
- The seed's own log line is `"🌱 Starting Bitoron.bd production seed script..."` (`prisma/seed.ts:11`).
- `package.json:40-42` registers `"prisma": { "seed": "npx tsx prisma/seed.ts" }` with no env prefix.
- `docs/deployment_checklist.md:31-36` instructs operators to run `npx prisma db seed` for fresh deploys.
- The seed is idempotent (upsert-by-email/phone); re-running **overwrites `passwordHash`** in place (`prisma/seed.ts:30,36`), so a re-seed silently resets the four passwords back to the committed plaintext values.

---

## 3. Runtime Sentinel Account (hardcoded, lazily DB-persisted)

Not in the seed file, but hardcoded and written to the DB on first guest checkout.

| Email | Phone | Name | Role | Created from (file:line) | Password source |
|---|---|---|---|---|---|
| `guest@bitoron.bd` | `+8800000000000` | Guest | none assigned (CUSTOMER-equivalent by default) | `src/app/actions/storefront/checkoutActions.ts:131-139` | **not available / no password** |

**Notes:**
- Lookup-then-create: `findFirst({ where: { email: "guest@bitoron.bd" } })` then `user.create({ name, email, phone, status })` if missing — **no `passwordHash`**, no credential `Account` created. Not loginable.
- Becomes a persistent shared foreign-key target for **all** guest orders — a single user row accumulates every guest checkout (attribution/privacy concern, but not a credential risk).
- Treated as a sentinel across the codebase: exempted from email-verification/edit flows (`src/app/actions/admin/userActions.ts:391,478`); suppressed from outbound email (`src/lib/services/OrderNotificationService.ts:20,123`, `GUEST_EMAIL` constant).

**Other `@bitoron.bd` addresses are NOT user accounts** — they are SMTP sender identities only: `noreply@bitoron.bd`, `info@bitoron.bd`, `support@bitoron.bd` (`src/lib/email/smtpClient.ts:23,30`; `src/lib/admin/store/seed.ts:367-368`). No password, no login.

---

## 4. In-Memory Mock / UI-Demo Rosters (NOT persisted, NOT loginable)

These never call Prisma. They populate the legacy admin-panel mock store and unit tests. Listed because they contain hardcoded email/phone patterns that could be mistaken for real users — but they have **no credentials and cannot log in**.

### 4.1 Demo reviewer / customer pool — `src/data/catalog/reviewers.ts:20-51`
- **30 entries**, all `@example.com`, phones `01711000001`–`01711000030` (e.g. `tanvir@example.com`, `nusrat@example.com`, …).
- Forced to `role: "CUSTOMER"` and `passwordHash: null` when mapped into mock customers at `src/lib/admin/mockData.ts:127-139`.
- One (`usr_jamal`) marked `status: "SUSPENDED"` (`reviewers.ts:29`); two marked `verified: false` (`reviewers.ts:25,49`).

### 4.2 Mock reseller roster — `src/lib/admin/store/seed.ts:412-425`
- **12 entries**, all `@example.com`, Bangladeshi-format phones (e.g. `01711-223344`). Mix of ACTIVE / PENDING / SUSPENDED.
- Populates the in-memory admin demo state via `seedResellers()` (`seed.ts:427-445`). No passwords, no Prisma calls.

### 4.3 Test fixtures — `*.test.ts` (in-memory, cleared each run)
- `src/lib/auth/auth.test.ts:54-60` — RESELLER fixture (Tanvir Ahmad, `01711223344`); cleartext fixture password at `auth.test.ts:58` (throwaway, not a real account).
- `src/lib/admin/adminWorkflows.test.ts:17-23` — RESELLER fixture (Rahim Store Owner, `01811223344`); cleartext fixture at `:20`.
- `src/lib/test/marketplaceIntegration.test.ts`, `src/lib/finance/finance.test.ts` — synthetic ids only (`usr_reseller_e2e`, `usr_admin_e2e`, `usr_reseller_test`); no credentials.
- Auth contexts in `auth.test.ts:27-40` use synthetic ids (`u_admin`, `u_reseller`, `u_pending`, `u_customer`); no DB rows.

---

## 5. Environment / Config Files

**Tracked vs untracked (via `git ls-files`):**
- **Tracked:** `.env.example` only.
- **Untracked (gitignored, local only):** `.env`, `.env.seoul-backup`.

**Keys present (names only — no values reproduced):**

| Key group | In `.env.example` (tracked) | In `.env` / `.env.seoul-backup` (untracked) |
|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | **templated placeholders** (`[project]`, `[password]`, `[region]`) — safe ✅ | real connection strings (local only) |
| `BETTER_AUTH_SECRET` | empty `""` — safe ✅ | real value (local only) |
| `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` / `CLOUDINARY_CLOUD_NAME` | empty `""` — safe ✅ | real values (local only) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | benign host/port (`smtp.hostinger.com`, `465`, `true`) | same |
| `SMTP_SYSTEM_USER` / `SMTP_SUPPORT_USER` | sender identities only (`noreply@bitoron.bd`, `info@bitoron.bd`) — not logins | same |
| `SMTP_SYSTEM_PASS` / `SMTP_SUPPORT_PASS` | empty `""` — safe ✅ | real values (local only) |
| `BETTER_AUTH_URL` | `http://localhost:3000` | real origin |

**Key finding:** **No `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SUPERADMIN_*`, or any admin-credential env keys exist anywhere.** Admin accounts come entirely from the seed script (§2) or the in-app provisioning actions (§8) — never from env. `.env.example` is clean: every secret key is empty or a templated placeholder. The untracked `.env` / `.env.seoul-backup` contain real secrets but are not committed; their on-disk presence is a local-hygiene consideration only.

**Other config:** `next.config.ts` (no secrets; sets version headers — note the commit header value `bc5cb72` is stale vs current HEAD `85bd45d`, cosmetic only). No `vercel.json`, no `Dockerfile`, no `docker-compose`.

---

## 6. Documentation Exposure

| Location | What's exposed | Severity |
|---|---|---|
| **`PROJECT_STATUS.md:183-185`** (TRACKED) | "Quick Reference" table prints **plaintext passwords** for `admin@bitoron.bd`, `reseller@bitoron.bd`, `customer@bitoron.bd` (the **superadmin** password is NOT in this doc). Values match the seed literals exactly. | 🔴 Critical — plaintext creds in a tracked doc |
| `docs/deployment_checklist.md:31-36` (TRACKED) | Instructs operators to run `npx prisma db seed` for fresh production deploys ("seeds default roles, super admin, demo reseller…"). | 🟠 Wired to real behavior |
| `Bitoron_Reseller_Operations_Phase2_Report.md:46,48,72` | References the seeded emails as QA logins (emails only, no passwords). | 🟡 Identifier only |
| `Bitoron_Phase2C_A_Implementation_Plan.md:246`, `Bitoron_Phase2C_B_RBAC_Hierarchy_Implementation_Plan.md:218` | List the four seeded emails as QA test accounts (emails only). | 🟡 Identifier only |
| Various audit docs | Reference the `guest@bitoron.bd` sentinel (no credential) and **warn** that seed passwords must be rotated. | ✅ Warnings, not leaks |
| `README.md` | Stock Next.js boilerplate; no credentials. | ✅ Clean |
| `CLAUDE.md` / `ZCODE.md` | No credentials. (No `AGENTS.md` exists.) | ✅ Clean |

**The only doc that prints real credentials is `PROJECT_STATUS.md:183-185`.**

---

## 7. UI Surfaces That Expose Demo Accounts

| Location | Exposed to | What's shown | Severity |
|---|---|---|---|
| **`src/components/admin/AdminLogin.tsx:127-131`** (TRACKED, live UI) | **Every unauthenticated visitor of `/admin`** | `Demo: admin@bitoron.bd · manager@bitoron.bd · superadmin@bitoron.bd (any password)` | 🔴 Critical |
| `src/components/admin/settings/SettingsManager.tsx:294-310` | Admins only | "Reset demo data" button (resets the legacy mock store, **not user accounts**) | 🟡 Unrelated "demo" concept |
| `src/components/checkout/PaymentMethodSelector.tsx:70` | Storefront customers | "This is a demo checkout — no real payment is processed." | 🟡 Unrelated |

**About the AdminLogin "(any password)" hint:** it is **factually wrong**. `src/lib/auth/betterAuth.ts:25-56` uses standard Better Auth `emailAndPassword` with hash verification — there is **no** `disablePasswordVerification`, no dev backdoor, no `NODE_ENV`-gated login skip. The real password for each advertised account is the seed value. So the UI simultaneously (a) leaks three account identifiers to the public, (b) advertises a fourth (`manager@bitoron.bd`) that does not exist, and (c) prints a false security claim.

---

## 8. Legitimate Admin-Provisioning Paths (the correct way to grant/reset access)

> Since the Phase 2C audit baseline, the codebase has proper in-app admin provisioning. These are the recommended paths and **do not depend on the seed credentials**. (Documentation only — no code changed here.)

### 8.1 Create a new admin/manager/staff — `createAdminUserAction`
`src/app/actions/admin/userActions.ts:331-…`
- **Guard:** `requireRole(["ADMIN", "SUPER_ADMIN"])` (`:335`). Granting SUPER_ADMIN requires the caller to already be SUPER_ADMIN (`:346-348`).
- **Credential handling:** a random 24-byte hex password is generated and hashed with Better Auth's hasher; **the admin never sees it** (`:355-356`). The new user can sign in only after completing the password-reset email this action triggers (`:395`).
- **Atomic:** `User` + credential `Account` + `UserRole` + `AuditLog(USER_CREATED)` in one transaction (`:358-…`).
- **Verdict:** secure pattern — no hardcoded credentials, no plaintext, audit-logged. ✅

### 8.2 Change an existing user's role — `changeUserRoleAction`
`src/app/actions/admin/roleActions.ts:82-165`
- **Guard:** `requirePermission("role.assign")` — held by ADMIN + SUPER_ADMIN (`:88`).
- **Hierarchy rules:**
  - Cannot change own role (prevents self-lockout) (`:95-97`).
  - Only SUPER_ADMIN can grant SUPER_ADMIN (`:99-101`) or modify an existing SUPER_ADMIN (`:114-116`).
  - Cannot demote the last active SUPER_ADMIN — requires promoting another first (`:118-132`).
- **Atomic + immediate:** `deleteMany` old roles + `create` new role + `deleteMany` sessions (so the new role takes effect with no cookie-cache window) + `AuditLog(ROLE_CHANGED)` with `fromRoles`/`toRole`/`reason` (`:139-156`).
- **Verdict:** secure, well-guarded. ✅

### 8.3 Customer → RESELLER (self-service application)
- `src/lib/actions/sessionActions.ts:60` (`userRole.upsert`) grants RESELLER on "Become a Reseller" signup, with `Reseller.status = PENDING` — role is held but no transactions allowed until admin activation. Intentional, not an escalation risk.

---

## 9. How to Reset Admin Access Safely

Ranked from safest/most-preferred to last-resort. **None of these require the committed seed passwords.**

### Option A — Rotate an existing admin's password via the forgot-password flow (preferred)
1. Have the admin (or an admin acting for them) trigger `/forgot-password` with their email.
2. Better Auth's `sendResetPassword` callback (`src/lib/auth/betterAuth.ts:33-54`) emails a reset link.
3. The admin sets a new private password at `/reset-password`.
4. No one else sees the new password; the committed seed value becomes irrelevant once the hash is overwritten.
- *Caveat:* works only if SMTP is configured and the admin's email is real (not the `guest@` or phone-only sentinel).

### Option B — Have another ADMIN/SUPER_ADMIN create a fresh admin account (preferred for new access)
1. A current SUPER_ADMIN (or ADMIN for non-SUPER_ADMIN roles) uses the admin UI backed by `createAdminUserAction` (`userActions.ts:331`).
2. A random password is generated server-side and immediately discarded; the new admin completes a password-reset email to set their own credentials.
3. Fully audit-logged as `USER_CREATED`.

### Option C — Promote an existing trusted user to ADMIN/SUPER_ADMIN
1. A SUPER_ADMIN uses `changeUserRoleAction` (`roleActions.ts:82`) to grant the role.
2. Old sessions are revoked in the same transaction; the change is audit-logged as `ROLE_CHANGED`.
3. The promoted user then sets a fresh password via Option A.

### Option D — Emergency bootstrap when all admin access is lost (last resort)
1. Run `npx prisma db seed` against the target database. This upserts the four seed accounts (including `superadmin@bitoron.bd`) with the committed passwords.
2. **Immediately** log in as `superadmin@bitoron.bd` and rotate the password via Option A, then use Option B/C to create a real, unique admin account.
3. Suspend or delete the four seed accounts once unique admin credentials exist.
- *Why this is last-resort:* it (re)creates accounts whose passwords are public in the repo. It must be followed by immediate rotation.

### Option E — Direct database intervention (last resort, breaks audit trail)
- Set `User.passwordHash` / `Account.password` directly via SQL using a freshly-computed Better Auth scrypt hash. **Not recommended** — bypasses the audit log and is error-prone (wrong hasher ⇒ "Invalid credentials", per the comment at `prisma/seed.ts:2-4`).

---

## 10. Production Seeded / Demo Account Risk Assessment

| Risk | Present? | Evidence | Severity |
|---|---|---|---|
| Seed credentials committed in plaintext | ✅ Yes | `prisma/seed.ts:49-52` | 🔴 Critical |
| Plaintext creds re-printed in a tracked doc | ✅ Yes (3 of 4) | `PROJECT_STATUS.md:183-185` | 🔴 Critical |
| Seed runs unconditionally in production (no `NODE_ENV` guard) | ✅ Yes | `prisma/seed.ts:11`; no guard in `prisma/`; `docs/deployment_checklist.md:31-36` | 🔴 Critical |
| Re-seed silently overwrites password hashes back to known values | ✅ Yes | upsert `update: { passwordHash }` at `seed.ts:30,36` | 🟠 High |
| Admin login UI advertises demo emails to the public | ✅ Yes | `AdminLogin.tsx:127-131` | 🔴 Critical |
| UI advertises a non-existent login (`manager@bitoron.bd`) | ✅ Yes | `AdminLogin.tsx:129` (no such user seeded) | 🟡 Medium (confusion) |
| UI prints a false "(any password)" auth-bypass claim | ✅ Yes | `AdminLogin.tsx:130` (no bypass exists; `betterAuth.ts:25-56`) | 🟠 High (misleading) |
| Seed creates a demo RESELLER with fabricated wallet balance | ✅ Yes | `prisma/seed.ts:56-79` (2500/1200/1300 BDT) | 🟠 High (financials) |
| Seed creates demo orders/withdrawals to demo phone | ✅ Yes | `prisma/seed.ts:265-357, 367, 393` | 🟠 High |
| Shared `guest@bitoron.bd` user accumulates all guest orders | ✅ Yes | `checkoutActions.ts:131-139` | 🟠 High (attribution/privacy) |
| API keys / SMTP passwords / JWT secret committed | ❌ No | `.env.example` all empty/templated; real secrets only in untracked `.env`/`.env.seoul-backup` | ✅ Clean |
| Admin credentials present in env files | ❌ No | no admin/email/password env keys exist | ✅ Clean |
| Hardcoded auth bypass / dev backdoor | ❌ No | `betterAuth.ts:25-56` standard verification | ✅ Clean |
| Migrations ship data rows | ❌ No | 13 migrations are pure DDL | ✅ Clean |
| Scripts create user/admin accounts | ❌ No | `scripts/` touches catalog/coupons only | ✅ Clean |

**Bottom line:** the platform ships with **working, publicly-known admin credentials** that are (a) committed in two tracked locations, (b) re-creatable in production by an unguarded seed script, and (c) advertised on the live login page. This is an **active, critical exposure** for any internet-facing deployment. The underlying auth *machinery* (Better Auth hash verification, in-app provisioning via `createAdminUserAction` / `changeUserRoleAction`) is sound — the exposure is the legacy seed/demo data, not the auth code.

---

## 11. Recommended Remediation (guidance only — no code changed in this audit)

Listed for prioritisation by whoever owns the fix. Locations only; no values.

1. **Remove demo-login UI block** at `src/components/admin/AdminLogin.tsx:127-131` (or gate it behind `process.env.NODE_ENV !== "production"`). P0
2. **Remove plaintext credentials from tracked doc** `PROJECT_STATUS.md:183-185`. P0
3. **Add a production guard to the seed** (`prisma/seed.ts`) so it refuses to run (or refuses to create the four demo accounts) when `NODE_ENV === "production"`. P0
4. **Rotate all four seed passwords** in every deployed environment (Options A/B in §9), then either delete the seed accounts or convert them into env-driven, non-default accounts. P0
5. **Stop re-running `npx prisma db seed` against production** (`docs/deployment_checklist.md:31-36`) for anything but first bootstrap; if bootstrap is needed, follow with immediate rotation (Option D → A). P0
6. **Rotate the on-disk secrets** in the untracked `.env` and `.env.seoul-backup` (DB DSN, `BETTER_AUTH_SECRET`, SMTP and Cloudinary credentials) as a hygiene measure, since they sat on disk. P1
7. **Decide on the `guest@bitoron.bd` sentinel**: either keep it clearly sandboxed (it already is, in code) or refactor guest checkout to not attach every order to one shared user row. P1
8. **Purge the fabricated demo reseller wallet/orders/withdrawals** (`prisma/seed.ts:56-79, 265-357`) from production before going live with real financials. P1

---

*End of audit. READ-ONLY. No code modified, no passwords changed, no users created, no commits made. No passwords, hashes, API keys, SMTP passwords, JWT secrets, or encryption keys were reproduced in this report — only file locations for authorised local inspection.*
