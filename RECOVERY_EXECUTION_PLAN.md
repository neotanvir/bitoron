# RECOVERY_EXECUTION_PLAN.md — Production Database Reconstruction (Planning Only)

**Date:** 2026-08-26 · **Status:** PLAN — nothing executed. No code modified, no SQL
run, no seeds, no deploys. Companion to `RECOVERY_SOURCES.md` (Phase 2 inventory).

**Repo state at planning time:** HEAD `bff33e5` (17 migrations; the last two create
`RateLimit` + add its `id` column). **Mumbai prod DB** (`ap-south-1`, ref
`uicmjpohlpninhvidsze`): schema present via historical `db push`, **no
`_prisma_migrations`**, no `RateLimit` table, all tables empty. **Seoul backup DB**
(`ap-northeast-2`, ref `drpyncobcwpepwkmcpsd`): frozen legacy data (5 users,
11 categories, 3 products, 5 orders, 1 reseller, wallets/withdrawals/coupons).

**Primary objective:** make the deployed app's auth work (missing `RateLimit` is a
P0 — every `/api/auth/*` request fails), then restore users and catalog.

---

## 0. Decision Points (owner approval needed BEFORE execution)

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | User/history track | **A — Clean relaunch:** `prisma db seed` (fresh hashes, no old orders) · **B — Full history:** copy Seoul rows (original ids, old orders visible) | **A** — seed re-hashes credentials with the *current* production `BETTER_AUTH_SECRET`; Track B's copied hashes only verify if the Seoul-era secret (in `.env.seoul-backup`) equals production's. If secrets differ, Track B logins silently fail. Track B also resurrects stale Session tokens unless excluded. |
| D2 | Email templates | run `prisma/seedEmailTemplates.ts` or skip | Run — `EmailTemplate` exists empty in prod; email flows degrade without rows. |
| D3 | Password rotation | rotate all 4 seed credentials immediately post-restore, or later | Immediately — plaintext is committed in `prisma/seed.ts:63-66` and reprinted in `PROJECT_STATUS.md:183-185`. |
| D4 | App version at execution | deploy HEAD (`bff33e5`) before/after Phase 1 | Deploy the app build matching the migration set (HEAD) **after** `migrate deploy` succeeds, before validation checkpoints. |

---

## 1. Migration Baseline Strategy (Phase 1)

**Problem:** Mumbai's schema was `db push`ed (no migration history). Running
`prisma migrate deploy` naively would replay all 17 migrations onto existing
tables and fail on `CREATE TABLE` conflicts.

**Strategy: mark history as applied, leave only the RateLimit pair pending.**

Mumbai's actual table structure equals the schema produced by migrations
`20260729193139_init` … `20260823200727_add_early_settlement_fields` (15
migrations — **including** the `db push` artifacts `EmailTemplate` and
`WithdrawalRequest.paymentDetails`, which pre-exist in Mumbai). Only the two
RateLimit migrations are genuinely missing.

Steps (in order, each gated on the previous):

1.1 `npx prisma migrate status` — initializes `_prisma_migrations` on Mumbai
    (expected: reports 17 found, none applied; may warn of drift — informational).
1.2 For **each of the 15 non-RateLimit migrations**, in date order:
    `npx prisma migrate resolve --applied "<migration_dir_name>"`
    (official CLI inserts the row with the correct checksum).
    - *Fallback if `resolve` refuses on a fresh table:* manually INSERT into
      `_prisma_migrations` (`migration_name`, `checksum` = sha256 of each
      `migration.sql`, `migration_type='default'`, `finished_at=now()`,
      `applied_steps_count=1`, `rolled_back_at=NULL`).
1.3 `npx prisma migrate status` — must now show **exactly 2 pending**:
    `20260825120000_add_rate_limit_model` and `20260826000000_add_rate_limit_id_field`.
1.4 `npx prisma migrate deploy` — applies both (CREATE TABLE `RateLimit`;
    ADD COLUMN `id`). Safe on the empty table (the NOT NULL `id` has no DB default).
1.5 `npx prisma migrate status` — must print **"Database schema is up to date"**.

**Known accepted residue:** the `EmailTemplate` / `paymentDetails` drift is never
captured in a migration file. It does not block anything (rows exist in Mumbai),
but a future *fresh-DB-from-migrations* rebuild would miss them. Optional hygiene
item (separate approval): a `capture_schema_drift` migration generated via
`prisma migrate diff --from-migrations --to-schema-datamodel --script`.

**Hard rules:** never `prisma migrate dev` or `migrate reset` against Mumbai.

---

## 2. Restore Order (Phases 2–4)

> Track A sequence below. Track B replaces Phase 2 as noted in §2.B.

### Phase 2A — Identity & RBAC (Track A)
2.1 `npx prisma db seed` (wired in `package.json` → `npx tsx prisma/seed.ts`;
    internally runs `seedRolesAndPermissions` from `seedRbac.ts`).
    Restores: 5 roles + permission grants, 4 users (SUPER_ADMIN/ADMIN/RESELLER/
    CUSTOMER) with fresh hashes, ACTIVE reseller "Bitoron Express Store" + wallet,
    11 categories, 2 brands, 3 products, coupons.
2.2 (D2=yes) `npx tsx prisma/seedEmailTemplates.ts`.
2.3 **Rotate all 4 passwords immediately** (in-app change-password; or
    `createAdminUserAction` for admins per the Dummy Accounts Audit).

### Phase 2B — Alternative: Track B (full history copy)
Only if D1=B and the `BETTER_AUTH_SECRET` check (§5.4) passes. Copy order (FK-safe,
inside one transaction per group, SELECT→INSERT by explicit column list):
Role, Permission, RolePermission → User, Account (**skip Session** — stale
Seoul tokens), UserRole → Address → Category, Brand → Product, ProductImage,
ProductVariant → Reseller → Wallet, WalletTransaction, WithdrawalRequest,
Withdrawal → Coupon → Order, OrderItem, OrderTimeline, OrderNote, Payment,
Notification, AuditLog. Expected: the 2 orphan OrderItems copy cleanly (no DB FK
on `OrderItem.productId`); then optionally Phase 3 enriches the catalog on top
(upserts by slug are safe over Seoul rows).

### Phase 3 — Catalog (both tracks)
3.1 `npx tsx scripts/migrate-catalog-data.ts` — upserts 11 categories,
    14 brands, **102 products** (+variants + inventory + image paths).
    Idempotent by slug/sku; overlaps with seed's 3 products update in place.

### Phase 4 — Application deploy & config
4.1 Deploy HEAD (`bff33e5`) to Hostinger (only after 1.4 succeeded — deploy order
    is load-bearing: migration first, app second).
4.2 Verify `.env` on the server still points at Mumbai + unchanged
    `BETTER_AUTH_SECRET` (rotating it invalidates every hash/session).

---

## 3. Validation Checkpoints (go/no-go gates)

| Gate | After | Checks (all must pass) |
|---|---|---|
| V1 | Phase 1 | `migrate status` = up to date; `RateLimit` table exists with `key` PK + `id` column; `GET /api/auth/get-session` returns **200/null** (not 500/empty); 3 rapid failed sign-ins → **429**; rows appear in `RateLimit` |
| V2 | Phase 2A/2B | Users=4 (+1 guest if B), Roles=5, UserRole links correct, Reseller=1 ACTIVE, wallet balances sane; **login works for each account**; old seed passwords rejected post-rotation |
| V3 | Phase 2A/2B | `EmailTemplate` populated (if D2); email test-send from admin panel succeeds |
| V4 | Phase 3 | Categories=11, Brands=14, Products≈102 (no duplicate slugs — `SELECT slug, COUNT(*) … HAVING COUNT(*)>1` returns none), variants+inventory rows > 0; storefront `/products` paginates, product detail renders, homepage rails populated, `/categories/<slug>` resolves for all 11 |
| V5 | Phase 4 | Login page loads for guests incl. deep links (`/login?redirect=/profile`); admin/reseller dashboards render for seeded roles; customer order history (Track B: 5 legacy orders visible) |
| V6 | Final | Smoke checklist: registration, login/logout, cart, Buy Now, COD checkout test order, order history, rate-limit 429 UX, admin read-only sweeps. Post-deploy M5 check: `SELECT DISTINCT "ipAddress" FROM "Session" …` shows real client IPs (not one shared IP) |

**Failure rule:** any gate fails → stop, do not proceed to the next phase,
evaluate §4.

---

## 4. Rollback Plan

- **R0 (any phase):** logical restore of the Phase-0 Mumbai dump:
  `pg_restore --clean --if-exists --no-owner --no-privileges -d "$DIRECT_URL" mumbai_pre_recovery_<ts>.dump`
  (drops current objects, restores the known pre-recovery state).
- **R1 (Phase 1 only):** `DROP TABLE IF EXISTS "RateLimit"` + truncate
  `_prisma_migrations` reverses the baseline entirely (nothing else was touched).
- **R2 (Phase 2A):** delete seeded rows deterministically — Users by the 4 known
  emails (cascades clear Account/UserRole/Addresses), Roles/Permissions by name,
  Reseller/Wallet by reseller userId; or simpler: R0 restore.
- **R3 (Phase 2B):** per-group transactions mean a failed group auto-reverts;
  otherwise R0.
- **R4 (Phase 3):** catalog script is idempotent-by-slug; to revert fully use R0.
- **R5 (app):** redeploy previous Hostinger build (`bce2894` known-good artifact)
  if the app release misbehaves — independent of DB state.
- **Seoul is never written** in any step (read/source-only); its dump is insurance.
- **Rollback triggers:** V1 500s persist; V2 logins fail; V4 duplicate slugs or
  storefront errors; any unexpected row counts; any command error not covered here.

---

## 5. Backup Plan BEFORE Execution (Phase 0 — do first, verify, then proceed)

5.1 **Mumbai pre-recovery dump** (schema + empty tables — the rollback anchor):
    `pg_dump --schema=public --no-owner --no-privileges -F c -f mumbai_pre_recovery_$(date +%Y%m%d_%H%M).dump "$DIRECT_URL"`
    — use `DIRECT_URL` (port 5432 session pooler), never the 6543 transaction
    pooler, for consistent dumps.
5.2 **Seoul full dump** (irreplaceable legacy data):
    same command against the Seoul `DIRECT_URL` → `seoul_full_backup_<ts>.dump`.
5.3 **Dump verification:** `pg_restore --list <dump> | head` shows expected tables;
    rehearse a restore into a scratch database (local Docker postgres or a Supabase
    branch) and re-run the Phase-2 row counts against it — rehearse Track B there
    first if D1=B.
5.4 **Secret consistency check (Track B only):** compare production
    `BETTER_AUTH_SECRET` with `.env.seoul-backup`'s value (locally, never printed).
    Different ⇒ Track B credential hashes will not verify ⇒ choose Track A.
5.5 **State snapshot:** record `migrate status` output, table counts, and
    `/api/version` commit before starting (execution log start point).
5.6 Store dumps off-machine (encrypted). Dumps contain password hashes — treat as
    secrets.

---

## Execution Summary (one screen)

```
Phase 0  backups (5.1–5.5)                          → verify, else ABORT
Phase 1  migrate status → resolve×15 → deploy       → V1 (auth unblocked)
Phase 2A prisma db seed (+templates) → rotate pwds  → V2, V3          [Track B: §2.B]
Phase 3  migrate-catalog-data.ts                    → V4
Phase 4  deploy app HEAD                            → V5
Final    smoke checklist + M5 IP check              → V6
```

**Adjacent items outside this plan's scope (flagged, not actioned):** the QF1
stale-cookie middleware lockout (returning visitors with pre-switch cookies still
bounce off `/login` until fixed — recommend scheduling the one-line middleware fix
with Phase 4's deploy); rotating/auditing `.env.seoul-backup` access.

*End of plan — no actions were performed in producing this document.*
