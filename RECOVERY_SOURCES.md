# RECOVERY_SOURCES.md — Bitoron Recovery Phase 2 (Read-Only Inventory)

**Date:** 2026-08-26 · **Mode:** READ-ONLY discovery. No code changes, no database
changes, no migrations run, no external systems connected. This file itself is the
only artifact created.

**Context:** Production (Mumbai Supabase, `ap-south-1`) is empty; the frontend
category structure still renders because it is backed by static data. This
document inventories every recoverable data source found in the repository,
git history, and the legacy Seoul backup database (queried read-only).

> **Credential disclosure policy** (matching `docs/ai/reports/Bitoron_Dummy_Accounts_Audit.md`):
> this report deliberately does **not** reproduce passwords. Where credentials
> exist in tracked files, only the file path + line number is given.

---

## 1. Category Sources & Complete Category Tree

### Sources found

| # | Source | Type | Categories | Notes |
|---|---|---|---|---|
| C1 | `src/data/catalog/categories.ts` | Static catalog (tracked) | **11** (flat, positions 1–11) | The "surviving frontend structure". Slugs align with `src/data/navigation.ts` nav links |
| C2 | `prisma/seed.ts:83–147` | Seed (tracked) | **11** + 1 parent link | `honey` → child of `foods` (the only hierarchical relation anywhere); adds `imageUrl: /categories/*.svg` |
| C3 | `scripts/migrate-catalog-data.ts` | DB upsert script (tracked) | consumes C1 | Upserts categories/brands/products/variants/inventory; this is how Seoul got its later 7 categories |
| C4 | Seoul backup DB (`ap-northeast-2`) | Live data (read-only query) | **11 rows** | Merged result of C2 (4 rows, Jul 29, `imageUrl` null) + C3 (7 rows, `imageUrl` set) |
| C5 | `src/data/navigation.ts:23–41` | Static nav (tracked) | 8 links | Subset shown in header/homepage grid — explains why links render with an empty DB |
| C6 | `prisma/migrations/*` | Migrations | **0** | No category data in any migration file — categories live only in seeds/static data |

### Complete category tree (canonical, merged across C1/C2/C4)

| Position | Name | Slug | Parent | Present in |
|---|---|---|---|---|
| 1 | Electronics¹ | `electronics` | — | C1, C2, C4, C5 |
| 2 | Beauty & Personal Care² | `beauty-personal-care` | — | C1, C2, C4, C5 |
| 3 | Fashion & Accessories | `fashion-accessories` | — | C1, C2, C4, C5 |
| 4 | Home & Kitchen | `home-kitchen` | — | C1, C2, C4, C5 |
| 5 | Health & Wellness | `health-wellness` | — | C1, C2, C4, C5 |
| 6 | Sports & Outdoors | `sports-outdoors` | — | C1, C2, C4, C5 |
| 7 | Baby & Kids | `baby-kids` | — | C1, C2, C4, C5 |
| 8 | Books & Stationery | `books-stationery` | — | C1, C2, C4, C5 |
| 9 | Automotive | `automotive` | — | C1, C2, C4 |
| 10 | Foods & Organic | `foods` | — | C1, C2, C4 |
| 11 | Raw Honey | `honey` | `foods` | C1 (flat), C2, C4 (hierarchical) |

¹ Seoul DB row is named "Electronics & Gadgets" (seed-era name; static catalog says "Electronics").
² Seoul DB row is named "Beauty & Care" (seed-era name; static catalog says "Beauty & Personal Care").

All 11 Seoul `Category` ids (for reference in any future restore): `cms6i4bow…`,
`cms6i4d7y…`, `cms6i4ein…`, `cms6i4fwd…`, `cms7vi3z4…`, `cms7vi5bq…`, `cms7vi6nq…`,
`cms7vi7zn…`, `cms7vi98o…`, `cms7viar9…`, + automotive row (full ids available in
the Phase-2 comparison transcript).

---

## 2. Admin / User Recovery Sources

### Seed accounts (authoritative recovery path)

`prisma/seed.ts:63–66` — four database-loginable accounts, upserted with Better
Auth scrypt hashes (plaintext committed at the call sites; **not reproduced here**):

| Email | Role | Phone | Name | Credential location |
|---|---|---|---|---|
| `superadmin@bitoron.bd` | SUPER_ADMIN | 01700000001 | Super Admin | `prisma/seed.ts:63` |
| `admin@bitoron.bd` | ADMIN | 01700000002 | Admin User | `prisma/seed.ts:64` |
| `reseller@bitoron.bd` | RESELLER | 01700000003 | Demo Reseller | `prisma/seed.ts:65` |
| `customer@bitoron.bd` | CUSTOMER | 01700000004 | Demo Customer | `prisma/seed.ts:66` |

The seed also restores the linked entities: ACTIVE reseller profile
"**Bitoron Express Store**" (`storeSlug: bitoron-express`) + wallet (2,500 total /
1,200 held / 1,300 available) (`prisma/seed.ts:69–92`).

### Other sources found

| # | Source | What it contains |
|---|---|---|
| U1 | `prisma/seedRbac.ts:19–23` | The five roles: `SUPER_ADMIN`, `ADMIN`, `MANAGER` (read-only ops), `RESELLER`, `CUSTOMER` + permission grants (e.g. `role.assign` → SUPER_ADMIN, ADMIN) |
| U2 | `PROJECT_STATUS.md:183–185` | Reprints three of the four seed credentials (tracked doc — flagged by the Dummy Accounts Audit; rotate on recovery) |
| U3 | `docs/ai/reports/Bitoron_Dummy_Accounts_Audit.md` | Full account inventory, credential locations, and the **recommended non-seed provisioning path**: `createAdminUserAction` (random password, email-reset gated, audit-logged) |
| U4 | `src/components/admin/AdminLogin.tsx:127–131` | Demo-credential banner (now dev-only since M5) — names the three admin-tier emails |
| U5 | Seoul backup DB (read-only) | The four seeded users + `Account` credential rows + `UserRole` links **already exist there** (ids in the Phase-2 comparison report) — an alternative to re-seeding |
| U6 | Git history | Seed introduced in `244ac13` (Better Auth/RBAC/Supabase integration); SUPER_ADMIN separation in `80ceaa0`; credentials have been in-tree since `244ac13` |
| U7 | `prisma/seedEmailTemplates.ts` | `EmailTemplate` rows (table exists empty in both DBs) |
| U8 | `prisma/seed.ts` (later sections) | 2 brands (Bitoron Essentials, Tropica Organic), 3 products, coupons — matches the Seoul dataset |

**Security note for any recovery:** the four seed passwords are committed in
plaintext (and 3 are reprinted in a tracked doc). If seeds are used to restore
production, change all four passwords immediately via the in-app flows; prefer
`createAdminUserAction` for admin provisioning per the Dummy Accounts Audit.

---

## 3. Product / Catalog Recovery Sources (context for Phase 1/2)

| Source | Products | Notes |
|---|---|---|
| `src/data/catalog/products.*.ts` (static) | **102** | electronics 16, beauty 14, fashion 14, home 14, health 12, sports 10, baby 10, books 6, automotive 6 — with brands, SKUs, prices, stock, ratings, marketing copy |
| `src/data/catalog/brands.ts` (static) | 14 brands | |
| `prisma/seed.ts` | 3 products | T900 watch, ANC earbuds, Sundarban honey (matches Seoul DB) |
| Seoul backup DB | 3 products | Same three; no images anywhere (`ProductImage` empty) |

`scripts/migrate-catalog-data.ts` is the wired path that turns the 102-product
static catalog into database rows (categories → brands → products → variants →
inventory → local image paths). It has never been run against Mumbai (0 rows).

---

## 4. Aurora / Laravel Migration Compatibility

**No Aurora/Laravel artifacts exist in this repository.** Searches performed
(read-only): full-text grep of `docs/`, `README.md`, `PROJECT_STATUS.md`, all
source trees for `laravel|aurora|mysql` (zero hits); git history
`git log --all -S` for both terms (zero commits); no PHP files, no
`database/migrations` (Laravel-style) directory, no MySQL connection strings in
any env file, stash, or historical commit. The stack is and has always been
Next.js + Prisma + PostgreSQL (Supabase).

**Conclusion:** an Aurora/Laravel compatibility inspection is **not possible from
this repository** — there is nothing to inspect and nothing was connected (per
instruction). If a legacy Laravel/Aurora system exists, it lives outside this
repo and its artifacts (schema dumps, migration files) would need to be supplied
separately before any compatibility analysis.

---

## 5. Recovery Runbook Candidates (NOT executed — inventory only)

Listed smallest-to-largest; all are pre-existing repo mechanisms, no new code needed:
1. `prisma/seed.ts` → restores 4 users + roles + reseller + 3 products + categories (requires the Mumbai baselining fix first).
2. `prisma/seedRbac.ts` → roles + permissions.
3. `scripts/migrate-catalog-data.ts` → full 102-product catalog + 11 categories + 14 brands + inventory.
4. Seoul→Mumbai data copy (per the Migration Impact Report: no blocking conflicts; skip Sessions).

**Known prerequisite (from earlier findings):** Mumbai lacks `_prisma_migrations`
and the `RateLimit` table — baseline + `prisma migrate deploy` must precede any
of the above, or the deployed app's auth stays broken regardless of restored users.
