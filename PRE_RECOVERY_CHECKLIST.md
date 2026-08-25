# PRE_RECOVERY_CHECKLIST.md — Phase 4 Pre-Execution Safety Audit

**Date:** 2026-08-26 · **Mode:** PLANNING/AUDIT ONLY. No commands executed, no files
modified (except this document), no database connections made in this phase.
Audits `RECOVERY_EXECUTION_PLAN.md` against `RECOVERY_SOURCES.md`, repo state at
HEAD `bff33e5`, and read-only evidence collected in Phases 1–2.

**Verdict:** plan is sound and approved for execution **with the amendments
below** — 4 blocking cautions (B1–B4) and a new mandatory staging-rehearsal gate.

---

## 1. `prisma migrate resolve` Sequence — VERIFIED with one safeguard

Sequence (from plan §1): `migrate status` → `resolve --applied ×15` → `status`
(must show 2 pending) → `migrate deploy` → `status` (up to date). Correct order;
resolve must use each **migration directory name** verbatim.

- ✅ No phase applies SQL to tables that already exist (resolve only writes
  `_prisma_migrations` rows; deploy applies only the 2 pending RateLimit files).
- ⚠️ **Safeguard S1:** `migrate resolve` on a database without `_prisma_migrations`
  may error in some Prisma versions. `migrate status` runs FIRST (initializes the
  table). If resolve still refuses, use the documented fallback: create the table
  with Prisma's standard DDL and INSERT rows with `checksum` = sha256 of each
  `migration.sql` (`migration_type='default'`, `finished_at=now()`,
  `applied_steps_count=1`, `rolled_back_at=NULL`).
- ⚠️ **Safeguard S2:** never let any step fall through to `migrate dev` /
  `migrate reset` (tab-completion / habit risk on a shared DB).

## 2. Exact Migrations to Mark Applied — CONFIRMED (15 of 17)

**Mark applied (in this order):**
1. `20260729193139_init`
2. `20260803060232_reseller_settlement_schema`
3. `20260803065500_reseller_profile_fields`
4. `20260806040020_add_media_asset`
5. `20260807195547_add_reseller_pricing_fields`
6. `20260807212436_add_reseller_subscription_and_deposit_override`
7. `20260808043353_add_order_platform_cost`
8. `20260809143940_add_email_log`
9. `20260809174234_add_reseller_profit_wallet_type`
10. `20260809174235_add_wallet_transaction_order_type_unique`
11. `20260809200610_add_order_note_author_role`
12. `20260809201014_add_order_deposit_proof_workflow`
13. `20260811113725_add_order_contact_email`
14. `20260819000000_add_media_folder`
15. `20260823200727_add_early_settlement_fields`

**Leave pending (deploy applies these):** `20260825120000_add_rate_limit_model`,
`20260826000000_add_rate_limit_id_field` (id column required by the Better Auth
adapter factory — verified in `bff33e5`'s schema comment).

**Expected `migrate status` outputs:** before baseline — *"17 migrations found"*,
all listed as *not yet applied* (despite schema existing — this is expected;
**capture this output** as the baseline evidence the plan requires); after
resolve — *"2 migrations found … not yet applied"* listing exactly the two
RateLimit entries; after deploy — *"Database schema is up to date!"*.

## 3. Conflicts with Existing Mumbai Schema — NONE FOUND (evidence-backed)

- **Table inventory** (Phase-1/2 read-only probes): Mumbai holds every
  current-schema table **except** `RateLimit` (43 tables, incl. `EmailTemplate`,
  `EmailLog`, `MediaAsset`, `MediaFolder`, `CommissionRecord`); `_prisma_migrations`
  absent.
- **Column-level** (Phase-2 diffs): Mumbai already carries every post-init column
  the 15 migrations introduce (`isEarlySettlement`, `contactEmail`, all
  `depositProof*`, `WalletTransaction.status`/`withdrawalRequestId`,
  `OrderNote.authorRole`, reseller pricing/subscription fields, `platformCost`).
- **Shadow-DB replay test** (Phase 2): replaying all migrations yields
  current-schema-minus-(`EmailTemplate` + `WithdrawalRequest.paymentDetails`) —
  both of which exist in Mumbai via `db push`. Net: marking the 15 applied is
  **truthful**; the only real schema delta is the missing `RateLimit` table.
- `migrate deploy` does **not** re-verify applied migrations' DDL — no false
  conflicts after baselining. The two pending files conflict with nothing:
  `CREATE TABLE "RateLimit"` (absent today) + `ADD COLUMN "id" TEXT NOT NULL`
  (safe on the empty table; no DB-level default needed at this size).
- **Accepted residue (not a conflict):** the `EmailTemplate`/`paymentDetails`
  drift stays outside migration history — affects only future fresh rebuilds.

## 4. `prisma/seed.ts` Destructive Audit — ⚠️ 2 FINDINGS (B1, B2)

**Every table touched (full file read, 409 lines):**

| Operation | Tables | Behavior |
|---|---|---|
| Upsert (idempotent, keyed) | `Role`, `Permission`, `RolePermission` (via seedRbac), `User`, `Account`, `UserRole`, `Reseller`, `Wallet`, `Category` ×11, `Brand` ×2, `Product` ×3, `Coupon` ×2, `EmailTemplate` (separate script, upserts only) | **Overwrites** the update branch (name/phone/passwordHash/status, reseller profile, wallet balances, category/brand/product fields, coupon rules) with seed values on any re-run |
| **DELETE** | `Order` — `deleteMany({ orderNumber IN ("BIT-20260720-0001","BIT-20260725-0002") })` (seed.ts:249) | Cascades away those orders' items, payments, timeline. Scoped to the seed's own demo numbers — harmless on empty Track A, **destructive after Track B** (those numbers are the copied legacy orders) |
| Create (NOT idempotent) | `Address` ×1, `Order` ×2 (with items+payments), `WalletTransaction` ×2, `Withdrawal` ×2 | **Duplicate on every re-run** (no unique constraints on these fields). Seoul's 14 withdrawals vs the seed's 2 is direct evidence of repeated runs historically |

- **B1 (blocking):** run `prisma db seed` **exactly once**, only in Phase 2A, and
  **never** after a Track-B copy (the deleteMany would erase legacy orders).
- **B2 (blocking):** seed has **no environment guard** and uses whatever
  `DATABASE_URL` is active — before running, print/verify the target host is the
  intended database (`ap-south-1` for production, or the staging DB in rehearsal).
- Reminder (plan D3): rotate all 4 credentials immediately after seeding.

## 5. `scripts/migrate-catalog-data.ts` Destructive Audit — ⚠️ 2 FINDINGS (B3, B4)

Full read (259 lines). Operations: `category.upsert` (slug), `brand.upsert`,
`product.upsert` (slug = static id), `productVariant.upsert`, `inventory.upsert`,
and per product **`productImage.deleteMany({ productId })` + recreate**.

- **Overwrite semantics:** upsert update-branches overwrite price/cost/status/
  description/stock with static-catalog values — e.g. seed's T900 ৳1,250 becomes
  the catalog's ৳1,450. Intentional; document for owner sign-off.
- **B3 (blocking):** the image delete-and-recreate **replaces any existing images**
  for the 102 products. Harmless today (0 images anywhere) but must run
  **before** any real media uploads, and never re-run after media is curated.
- **B4 (caution):** no `$transaction` wrapper — interruption leaves a partial
  catalog; a re-run heals (all upserts keyed) but re-triggers B3's image reset.
  Also no env guard → same DATABASE_URL verification as B2 before running.
- Skips (not failures): products whose static `categoryId` is unmapped are
  skipped and reported — expected skip count 0 (all 11 categories seeded first).

## 6. Rollback Feasibility — VERIFIED, with dependency notes

- **Primary (R0):** restore the Phase-0 Mumbai dump (`pg_restore --clean
  --if-exists`). Because the dump predates baselining, it restores the exact
  pre-recovery state (schema present, no `_prisma_migrations`, no `RateLimit`,
  zero data). Fully feasible — the dump is small (schema-only content).
- **Phase-1 surgical (R1):** `DROP TABLE "RateLimit"` + clear `_prisma_migrations`
  reverses baselining atomically; nothing else is touched.
- **Phase-2A surgical (R2):** possible but dependency-ordered — delete the 2 demo
  orders first (cascade items/payments/timeline), then wallet transactions →
  withdrawals → wallet → reseller, then users (User deletes cascade Account/
  Session/UserRole/Address, but `Order.userId` is **Restrict** — users with
  remaining orders cannot be deleted). Prefer R0.
- **Non-reversible-by-script:** duplicate ledger rows created by an accidental
  seed re-run (B1) need manual cleanup — another reason the dump gate is mandatory.
- **Seoul:** read-only source in every path; never written, never at risk.

## 7. Required Backups Before Execution — MANDATORY GATE (B0)

Create the recovery folder first; execution may not start until every item is ✓:

```
bitoron-recovery-2026-08-26/
├── mumbai_pre_recovery.dump      # pg_dump -F c, schema+data, via DIRECT_URL :5432
├── seoul_full_backup.dump        # same, Seoul DIRECT_URL (irreplaceable legacy data)
├── mumbai_schema.sql             # pg_dump --schema-only (baseline evidence)
├── env-backup.txt                # ALL .env files incl. .env.seoul-backup + production
│                                 #   env values (SECRETS — store encrypted, never commit)
├── cloudinary-export.json        # best-effort DAM export (prod assets = 0 today; covers
│                                 #   config/folders for future reference)
├── git-version.txt               # HEAD commit (bff33e5), `migrate status` output,
│                                 #   sha256 of each migration.sql (baseline checksums)
└── verification.log              # pg_restore --list outputs + rehearsal results
```

Verification: `pg_restore --list` shows expected tables for both dumps; store
copies offsite (cloud drive + local HDD); dumps contain password hashes — treat
as secrets.

**NEW MANDATORY GATE (from owner review) — Staging rehearsal before production:**
rebuild the full sequence in a scratch database (local Docker Postgres or a
Supabase branch): restore `mumbai_pre_recovery.dump` → baseline ×15 → deploy →
seed ×1 → catalog script → then compare:

| Check | Expected |
|---|---|
| `migrate status` | up to date; 17 applied |
| RateLimit | exists; `key` PK + `id` column |
| Users / Roles / UserRole | 4 / 5 / 4 |
| Reseller / Wallet | 1 ACTIVE / balances 2500-1200-1300 |
| Categories / Brands / Products | 11 / 14 / ~105 (3 seed ∪ 102 catalog, no duplicate slugs) |
| Orders / Items / Payments (demo) | 2 / 2 / 2 (Track A) |
| WalletTransaction / Withdrawal | 2 / 3 (exactly — duplicates ⇒ seed ran twice) |

Any mismatch → fix the runbook, re-rehearse. Production execution only after a
clean rehearsal.

---

## Final Go/No-Go Checklist

- [ ] B0 backups complete + offsite + `pg_restore --list` verified
- [ ] Track A vs B decided (D1); if B: `BETTER_AUTH_SECRET` match confirmed (§5.4 of plan)
- [ ] Staging rehearsal passed (all expected counts above)
- [ ] Pre-state captured: `migrate status` output + `/api/version` commit
- [ ] B2/B4 target-verification step in runbook (print DB host before each script)
- [ ] B1 seed-once rule + B3 images-before-media rule written into the runbook
- [ ] Rollback owner identified; R0 command tested against scratch DB
- [ ] Password rotation scheduled immediately post-seed (D3)
- [ ] QF1 middleware fix scheduled with the Phase-4 deploy (adjacent, separate approval)

*End of audit — no actions performed in producing this document.*
