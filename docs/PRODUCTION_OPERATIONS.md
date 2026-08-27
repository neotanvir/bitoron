# Bitoron.bd Production Operations & Safety Manual

**Document Version**: 1.0.0  
**Target Environment**: Production Supabase PostgreSQL (`ap-south-1` Mumbai)  
**Strict Directive**: Data Safety & Zero-Unapproved Migration Policy

---

## 1. Overview & Core Safety Invariants

This document establishes the operational procedures and safety rules for deploying, managing, and maintaining the Bitoron.bd production environment. 

> [!CAUTION]
> **STRICT DATABASE PROTECTION POLICY**
> 
> Following a historical database recovery incident, database data safety is the absolute highest priority. 
> Under NO circumstances may an automated process or developer execute the following commands against production without explicit written approval and a verified backup:
> 
> - `npx prisma db push`
> - `npx prisma migrate reset`
> - `npx prisma migrate dev`
> - `DROP TABLE` or `TRUNCATE` statements
> - Deletion or bulk modification of production records

---

## 2. Pre-Deployment Safety Checklist

Before ANY production code deployment or configuration change, the following checklist MUST be completed in order:

- [ ] **Step 1: Code Baseline & Local Invariants**
  - [ ] Working tree is clean (`git status`).
  - [ ] TypeScript typecheck passes with 0 errors (`npx tsc --noEmit`).
  - [ ] ESLint linting passes with 0 warnings/errors (`npm run lint`).
  - [ ] All 29 regression test suites pass (`npm run test:regression`).
  - [ ] Next.js production build succeeds (`npm run build`).

- [ ] **Step 2: Environment Target Verification**
  - [ ] `DATABASE_URL` targets the production pooler (`...pooler.supabase.com:6543/postgres?pgbouncer=true`).
  - [ ] `DIRECT_URL` targets the direct migration endpoint (`...pooler.supabase.com:5432/postgres`).
  - [ ] Secrets (`BETTER_AUTH_SECRET`, `SMTP_*`, `CLOUDINARY_*`) match production keys.

- [ ] **Step 3: Pre-Deployment Database Backup**
  - [ ] Execute `npm run db:backup`.
  - [ ] Confirm both `bitoron_prod_dump_<timestamp>.sql` and `bitoron_prod_data_<timestamp>.json` are generated in `./backups/`.
  - [ ] Confirm `bitoron_prod_metadata_<timestamp>.json` lists row counts for all 32 models.

- [ ] **Step 4: Backup Verification**
  - [ ] Execute `npm run db:verify-backup`.
  - [ ] Verify that SQL dump size > 0 and JSON snapshot size > 0.
  - [ ] Confirm 0 row loss against live production database tables.

- [ ] **Step 5: Code Deployment & Health Check**
  - [ ] Push clean commit to `origin/main`.
  - [ ] Monitor deployment logs for zero runtime errors.
  - [ ] Perform live smoke test (customer checkout, reseller panel, admin login).

---

## 3. Automated Database Backup Procedure

The Bitoron codebase provides an automated database backup utility that captures both a binary PostgreSQL dump (`pg_dump`) and a structured JSON data snapshot of all tables.

### Running a Backup

To create a pre-deployment database backup, run:

```bash
npm run db:backup
```

### Backup Artifacts Produced

The script creates three artifacts under `./backups/`:

1. **PostgreSQL Binary SQL Dump**: `bitoron_prod_dump_<timestamp>.sql`
   - Complete PostgreSQL `pg_dump` with `--clean --if-exists` flags.
2. **Structured JSON Data Snapshot**: `bitoron_prod_data_<timestamp>.json`
   - Standalone JSON snapshot containing every record across all 32 Prisma models.
3. **Metadata Manifest**: `bitoron_prod_metadata_<timestamp>.json`
   - Metadata including timestamp, git commit hash, DB host, project reference, and table row counts.

---

## 4. Backup Verification Procedure

Before proceeding with any database or code change, run the verification utility:

```bash
npm run db:verify-backup
```

### Verification Invariants Checked:
1. **File Existence**: Verifies that SQL dump and JSON snapshot files exist in `./backups/`.
2. **Non-Zero Size Guard**: Verifies that dump files are non-empty (> 0 bytes).
3. **Live DB Row Count Guard**: Queries the live database and compares table row counts against the metadata file. If any table shows fewer rows than the backup baseline, the script triggers an alert and exits with code 1.

---

## 5. Database Modification Policy & Workflow

If a database schema change or migration is strictly required for a new feature:

1. **Create an Implementation Plan & Risk Assessment**:
   - Document why the schema change is necessary.
   - Write the exact SQL / migration DDL statements.
   - Detail the risk assessment and data preservation strategy.
   - Formulate an explicit rollback plan.

2. **Obtain Explicit Approval**:
   - Present the plan to the lead reviewer and obtain explicit authorization before executing.

3. **Execute Pre-Migration Backup & Verify**:
   - Run `npm run db:backup`.
   - Run `npm run db:verify-backup`.

4. **Apply Migration**:
   - Execute migration via `DIRECT_URL`.
   - Run `npm run db:verify-backup` post-migration to confirm data integrity.

---

## 6. Emergency Disaster Recovery & Rollback Playbook

If a critical database corruption or unexpected data loss event occurs:

### Emergency Restoration Steps:

1. **Isolate Production Traffic**:
   - Put application into maintenance mode or halt active deployments.

2. **Locate the Latest Verified Backup**:
   - Open `./backups/` and select the most recent `bitoron_prod_metadata_<timestamp>.json`.

3. **Restore PostgreSQL SQL Dump**:
   Using `DIRECT_URL`:
   ```bash
   "C:\Program Files\PostgreSQL\17\bin\psql.exe" --dbname="<DIRECT_URL>" --file="./backups/bitoron_prod_dump_<timestamp>.sql"
   ```

4. **Verify Restoration**:
   - Run `npm run db:verify-backup <timestamp>` to confirm row counts match pre-incident metadata.

5. **Resume Traffic & Log Incident**:
   - Verify storefront and admin panel access.
   - Record an incident entry in `AuditLog` detailing root cause and recovery time.

---

*End of Operations Manual.*
