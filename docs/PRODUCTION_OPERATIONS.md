# Bitoron.bd Production Operations & Safety Manual

**Document Version**: 1.1.0  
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
  - [ ] All 30 regression test suites pass (`npm run test:regression`).
  - [ ] Next.js production build succeeds (`npm run build`).

- [ ] **Step 2: Environment Target Verification**
  - [ ] `DATABASE_URL` targets the production pooler (`...pooler.supabase.com:6543/postgres?pgbouncer=true`).
  - [ ] `DIRECT_URL` targets the direct migration endpoint (`...pooler.supabase.com:5432/postgres`).
  - [ ] Secrets (`BETTER_AUTH_SECRET`, `SMTP_*`, `CLOUDINARY_*`, `HOSTINGER_SFTP_*`) match production keys.

- [ ] **Step 3: Pre-Deployment Database Backup**
  - [ ] Backup & Recovery Center → **Backup Now** (or `npm run db:backup`), see `docs/PRODUCTION_BACKUP_RECOVERY.md`.
  - [ ] Confirm the new backup is **RECOVERABLE** (not merely "Integrity verified"; legacy JSON-only backups never count).
  - [ ] If offsite is configured, confirm offsite status **Verified** (remote size + SHA-256).
  - [ ] Until the Center has produced RECOVERABLE backups in production, ALSO take a manual workstation `pg_dump` and restore-test it.

- [ ] **Step 4: Backup Verification**
  - [ ] Re-verify the exact backup: Center → **Verify**, or `npm run db:verify-backup -- <backupId> --root=<dir>` → must print `RECOVERABLE`.
  - [ ] Optional: **Trial restore** (rolled back) → `RESTORE_TESTED`.

- [ ] **Step 5: Code Deployment & Health Check**
  - [ ] Push clean commit to `origin/main`.
  - [ ] Monitor deployment logs for zero runtime errors.
  - [ ] Perform live smoke test (customer checkout, reseller panel, admin login).

---

## 3. Automated Database Backup Procedure

**Authoritative reference: [`docs/PRODUCTION_BACKUP_RECOVERY.md`](./PRODUCTION_BACKUP_RECOVERY.md).**

Backups are produced by the application's own backup engine (no `pg_dump` binary required on the
server): a gzip-compressed, psql-restorable SQL dump of the application schema taken from one
read-only, repeatable-read snapshot, plus a metadata-only manifest. Each backup is verified
(SHA-256, gzip, framing, structure, schema completeness) and only then marked **RECOVERABLE**.

- Daily: token-protected `POST /api/internal/backups/scheduled` called by a scheduler (owner must configure — see the reference §5).
- Manual: Backup & Recovery Center → **Backup Now**, or `npm run db:backup`.
- Artifacts: `<BACKUP_STORAGE_DIR>/bk_<timestamp>_<random>/{bitoron_app_<id>.sql.gz, manifest.json}` (0600).
- The former JSON data snapshot (which contained password hashes and session tokens) is retired; legacy `bitoron_prod_*` files remain untouched and are never treated as recoverable.

---

## 4. Hostinger SFTP Offsite Backup Integration

Optional. One canonical configuration is used by both the uploader and the status display:

```env
HOSTINGER_SFTP_HOST="access.hostinger.com"
HOSTINGER_SFTP_PORT=65002
HOSTINGER_SFTP_USER="u123456789"
HOSTINGER_SFTP_PASSWORD="…"        # or HOSTINGER_SFTP_PRIVATE_KEY
HOSTINGER_SFTP_PATH="/backups"      # absolute, no '..'
HOSTINGER_SFTP_ENABLED=true         # "false" disables
```

(`HOSTINGER_SFTP_USERNAME` / `HOSTINGER_SFTP_PASS` are legacy aliases, still accepted and flagged.)

Each file is uploaded as `.partial`, verified by remote size **and** remote SHA-256, then renamed;
the result (`UPLOADED_VERIFIED` / `FAILED` + error) is stored on the backup record, shown in the
Center, and failures are emailed. Hostinger's separate daily website backup is a hosting-level layer
and is not a substitute (see the reference §1).

---

## 5. Backup Verification Procedure

Verify the exact backup you intend to rely on (there is no "latest" fallback):

```bash
npm run db:verify-backup -- <backupId> --root=<BACKUP_STORAGE_DIR>
```

It must print `RECOVERABLE`. "Integrity verified" alone is not enough. Live-database row counts are
not used as evidence of backup validity.

---

## 6. Database Modification Policy & Workflow

If a database schema change or migration is strictly required for a new feature:

1. **Create an Implementation Plan & Risk Assessment**:
   - Document why the schema change is necessary.
   - Write the exact SQL / migration DDL statements.
   - Detail the risk assessment and data preservation strategy.
   - Formulate an explicit rollback plan.

2. **Obtain Explicit Approval**:
   - Present the plan to the lead reviewer and obtain explicit authorization before executing.

3. **Execute Pre-Migration Backup & Verify**:
   - Create a backup (Center → Backup Now, or `npm run db:backup`) and confirm it is **RECOVERABLE**.
   - Note its backup id — a backup taken BEFORE a migration can only be restored onto the pre-migration schema.

4. **Apply Migration**:
   - Execute migration via `DIRECT_URL`.
   - Take a new backup afterwards; restores require the backup's migration list to match the live database.

---

## 7. Emergency Disaster Recovery & Rollback Playbook

If a critical database corruption or unexpected data loss event occurs:

### Emergency Restoration Steps:

1. **Isolate Production Traffic**:
   - Put application into maintenance mode or halt active deployments.

2. **Locate the newest RECOVERABLE backup from before the incident**:
   - Backup & Recovery Center history, `BACKUP_STORAGE_DIR`, or the SFTP offsite path.
   - Confirm with `npm run db:verify-backup -- <backupId> --root=<dir>` → `RECOVERABLE`.

3. **Restore**:
   - Normal path: Backup & Recovery Center → Restore (email-authorized, mandatory verified emergency
     backup, staged single-transaction restore, health checks). Requires `BACKUP_RESTORE_ENABLED=true`
     (owner approval) — see `docs/PRODUCTION_BACKUP_RECOVERY.md` §9–§12.
   - If the Center cannot be used: restore into an **empty** application schema from a trusted
     workstation — `psql --single-transaction -v ON_ERROR_STOP=1 --dbname="<DIRECT_URL>" -f bitoron_app_<id>.sql`
     (see the reference §13). Never run the legacy whole-database `pg_dump --clean` files against Supabase.

4. **Verify Restoration**:
   - Center health checks all PASS (status `COMPLETED`), or for a manual restore compare table row counts with `manifest.json` and check `/api/version`, `/`, `/products`, admin login.

5. **Resume Traffic & Log Incident**:
   - Verify storefront and admin panel access (everyone must sign in again after a restore).
   - The canonical restore record is `<BACKUP_STORAGE_DIR>/restore_log.jsonl` (survives the restore); add an incident note to `AuditLog` as a mirror.

---

*End of Operations Manual.*
