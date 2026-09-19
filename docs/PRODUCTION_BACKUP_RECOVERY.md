# Bitoron.bd — Production Backup & Recovery

**Scope:** the Bitoron application database (PostgreSQL schema `public` on Supabase).
**Status (2026-09-19):** live in production (commit `7f672d4`). The first manual production backup
was created and verified **RECOVERABLE** on 2026-09-18 (UTC). Automatic scheduling, offsite copies,
trial restores, retention and real restores stay **off** until the remaining owner steps in
[§14](#14-production-activation-owner-approval-required) are completed.

---

## 1. Two independent recovery layers

| Layer | What it is | What it recovers | Managed by |
|---|---|---|---|
| **1 — Hostinger website backup** | Hostinger's own daily backup of the hosting account | The hosted website/files (hosting-level disaster recovery) | Hostinger (external). Its exact scope is not visible from this codebase; do **not** assume it contains the Supabase database. |
| **2 — Bitoron verified PostgreSQL backup** | This system: daily application-database dumps, verified, optionally copied offsite | Every Bitoron table and row (users, catalog, orders, resellers, wallets, settings, …) at a precise point in time | This codebase (`src/lib/backup/`) |

Layer 1 is **not** a substitute for Layer 2. The database lives on Supabase, not on
Hostinger; only Layer 2 can restore application data precisely.

A third, manual safety net exists: an operator-run `pg_dump` from a trusted workstation
(e.g. `D:\Projects\bitoron-prod-backup-2026-09-15\…`, restore-tested 2026-09-15). Keep
producing one before any risky production change until Layer 2 has run successfully in
production.

---

## 2. Architecture

```
Scheduler (cron) ──POST /api/internal/backups/scheduled──▶ runScheduledMaintenance
SUPER_ADMIN ── Backup & Recovery Center (server actions) ──▶ runBackupJob / verify / trial / restore flow

runBackupJob:  lock ▶ BackupRecord CREATED ▶ application dump (+manifest, atomic) ▶ VERIFYING
               ▶ verify ▶ RECOVERABLE | VERIFIED | FAILED ▶ offsite copy (recorded) ▶ retention ▶ alerts
```

| Module (`src/lib/backup/`) | Responsibility |
|---|---|
| `appDump.ts`, `schemaIntrospect.ts`, `dumpFormat.ts` | Application dump: one REPEATABLE READ **READ ONLY** transaction; schema from PostgreSQL's catalog functions; data as text values; gzip + SHA-256 streamed; no `pg_dump` binary needed |
| `manifest.ts` | Manifest (metadata only) and the fixed table policy lists |
| `verify.ts` | The only code that decides VERIFIED / RECOVERABLE |
| `backupJob.ts` | Backup lifecycle, re-verify, trial restore, retention execution |
| `restoreEngine.ts` | Staged, single-transaction application restore; rolled-back trial load |
| `restoreFlow.ts`, `restoreCode.ts`, `restoreDto.ts` | Restore request state machine, bound authorization codes, client-safe views |
| `healthChecks.ts` | Post-restore checks |
| `jobLock.ts` | Lease-based backup/restore locks (`BackupJobLock` table) |
| `offsite.ts` | Hostinger SFTP copies, verified by remote size **and** remote SHA-256 |
| `retention.ts` | Conservative daily/weekly/monthly retention policy |
| `restoreLog.ts` | Append-only external restore log (`restore_log.jsonl`) |
| `monitoring.ts`, `notifications.ts`, `scheduler.ts`, `config.ts` | Status, alerts, cron endpoint auth, safe-by-default configuration |
| `paths.ts` | Filesystem confinement, atomic writes, restrictive permissions |
| `authz.ts` | SUPER_ADMIN gate (session identity + database role check) |

Storage layout (`BACKUP_STORAGE_DIR`, default `<app>/backups`):

```
<root>/bk_20260915T101500Z_1a2b3c4d5e6f/
    bitoron_app_bk_20260915T101500Z_1a2b3c4d5e6f.sql.gz   (0600)
    manifest.json                                         (0600)
<root>/restore_log.jsonl                                  (0600, append-only)
```

Pre-v1 files (`bitoron_prod_*`, `backup_index.json`) are **legacy**, shown as
"Legacy — NOT recoverable", and never modified or deleted by this system.

---

## 3. What a backup contains

- **Included:** every table, column, default, identity/sequence, enum, primary/unique/check/foreign
  key, index and row-level-security flag in schema `public`, plus all data — including
  `_prisma_migrations` (schema version) and `Account` password hashes (needed for users to sign in
  after a restore).
- **Data excluded (schema kept):** `Session`, `Verification`, `VerificationToken`, `RateLimit`
  (ephemeral auth state — restoring stale sessions would revive revoked logins; everyone signs in
  again after a restore), and `RestoreRequest`, `BackupJobLock` (authorization/lock state).
- **Never included:** Supabase-managed schemas (`auth`, `storage`, `realtime`, `vault`,
  `extensions`, `graphql`, …), event triggers, publications.
- **Refused (dump fails closed):** triggers or row-security policies on application tables,
  partitioned/inherited/foreign tables, schema-local domain/composite column types.
  Views/functions in `public` are reported as warnings (none exist today).
- **The manifest** (`manifest.json`) holds metadata only: ids, timestamps, commit, database host
  name (no user/password/URL), artifact size + SHA-256, schema fingerprint, migration list, per-table
  row counts, constraint/index counts. It never contains rows, hashes, tokens or credentials.
  The former JSON "data snapshot" (which contained password hashes and session tokens) is retired.

The artifact itself contains sensitive data (password hashes, customer PII). It is written 0600,
must never be placed under `public/`, and should be stored outside the deployed application
directory (`BACKUP_STORAGE_DIR`).

---

## 4. Verification semantics (exact)

| State | Meaning |
|---|---|
| `CREATED` / `VERIFYING` | In progress |
| `VERIFIED` | **Integrity** proven: exact backup id → its own directory (no fallback), manifest valid and naming this backup, SQL artifact present, regular file, non-empty, size = manifest = database record, SHA-256 = manifest = database record, full gzip decode (CRC), header/footer framing intact. Not restorable. |
| `RECOVERABLE` | VERIFIED **+ structure**: statement/data-row totals re-counted from the artifact match the manifest; every table's CREATE TABLE and exact data rows present (rows re-parsed, widths checked); excluded tables carry no data; all required Bitoron tables and every Prisma model present; enums/constraints/indexes re-counted match; applied migrations re-derived from the `_prisma_migrations` rows match; statements in restorable order. |
| `RESTORE_TESTED` | RECOVERABLE **+** a trial restore loaded it into an isolated schema inside a transaction, validated counts/constraints/indexes/enums/migrations, and **rolled back**. |
| `FAILED` | A stage failed (`failureStage`: DUMP, RECORD, LOCK, VERIFY, …). Always visible in history and alerted. |
| Legacy `PENDING`/`COMPLETED` | Old pipeline; never recoverable. |

"Snapshot-consistent" (internal, used only for emergency backups): VERIFIED + every structural
check except application completeness — a faithful, restorable copy of a database that is itself
missing tables. **Owner decision (2026-09-15):** such a snapshot may pass the emergency gate (§10)
but is always stored as `VERIFIED`, never `RECOVERABLE`, and can never be selected as a restore target.

**Failed trial restore (owner decision, 2026-09-15):** if a trial restore fails, the backup is demoted
to `VERIFIED` (`failureStage` = `TRIAL_RESTORE`, `recoverableAt` cleared) and cannot be selected as a
restore target. Re-verification does not re-promote it; only a later **successful** trial restore
returns it to `RESTORE_TESTED` (the Center keeps offering "Trial restore" for such backups).

Live-database row counts are **never** used as evidence that a backup is valid.

---

## 5. Automatic schedule (Layer 2)

- **Endpoint:** `POST /api/internal/backups/scheduled` with header `Authorization: Bearer <BACKUP_CRON_SECRET>`.
  Runs: expire stale restore requests → backup (type `SCHEDULED`) → verify → offsite → retention →
  optional trial restore (`BACKUP_RESTORE_TRIAL_ON_SCHEDULE=true`) → stale-backup alert.
  Returns 200 when the new backup is RECOVERABLE, 409 if another backup was running, 500 otherwise.
- **Monitoring endpoint:** `GET /api/internal/backups/health` (same bearer token): 200 when the newest
  RECOVERABLE backup is younger than `BACKUP_MAX_AGE_HOURS` (default 26 h), else 503.
- Both endpoints return 404 unless `BACKUP_CRON_SECRET` (≥ 32 characters) is set.
- **CLI equivalent:** `npm run db:backup -- --scheduled` (requires dev dependencies).

**Scheduler configuration (not yet configured in production — owner action):**
- *Preferred:* Hostinger hPanel → **Advanced → Cron Jobs** (verify it is available for this Web App plan),
  daily at a low-traffic time, command:
  `curl -fsS -X POST -H "Authorization: Bearer <BACKUP_CRON_SECRET>" https://bitoron.bd/api/internal/backups/scheduled`
- *Alternative:* any scheduler that can send an authenticated HTTPS POST (e.g. a scheduled GitHub
  Actions workflow using a repository secret). Adding such a workflow is a deployment-configuration
  change and needs owner approval.

Do not consider automatic backups active until the Center shows a recent **Last scheduled backup**.

---

## 6. Manual backup

- **Center:** `/admin/backup-recovery` → **Backup Now** (SUPER_ADMIN). Runs the same pipeline
  synchronously; only one backup runs at a time (database lease lock).
- **CLI:** `npm run db:backup` (manual) — exit code 0 only when the new backup is RECOVERABLE.
- **Verify one backup from files:** `npm run db:verify-backup -- <backupId> [--root=<dir>]`.

---

## 7. Offsite copies (Hostinger SFTP, optional)

Canonical variables (one parser shared by uploader and UI): `HOSTINGER_SFTP_HOST`,
`HOSTINGER_SFTP_PORT` (65002), `HOSTINGER_SFTP_USER`, `HOSTINGER_SFTP_PASSWORD` **or**
`HOSTINGER_SFTP_PRIVATE_KEY`, `HOSTINGER_SFTP_PATH` (absolute, default `/backups`),
`HOSTINGER_SFTP_ENABLED` (`false` disables). Legacy `HOSTINGER_SFTP_USERNAME` / `HOSTINGER_SFTP_PASS`
still work and are flagged for renaming.

- Each file uploads to `<path>/<backupId>/<name>.partial`, is checked by remote size **and** a
  SHA-256 computed from the remote copy, then renamed. Existing remote files are never overwritten.
- Result per backup: `offsiteStatus` = `UPLOADED_VERIFIED` | `FAILED` (with error) | `NOT_CONFIGURED` |
  `DISABLED`; `sftpUploaded`/`sftpVerifiedAt` set only on verified success.
- **Policy:** an offsite failure does **not** downgrade a locally RECOVERABLE backup, but it is
  visible in history, shown on the status card, and alerted. With offsite configured, retention
  never deletes a local backup that is not offsite-verified.
- `restore_log.jsonl` is mirrored to `<path>/logs/restore_log.jsonl` after every restore run.
- Remote retention is not automated (manage the remote directory manually).

---

## 8. Retention (conservative, opt-in)

**Disabled by default and initially (owner decision 2026-09-15):** nothing is deleted unless
`BACKUP_RETENTION_ENABLED="true"`. Set `BACKUP_RETENTION_ENABLED=false` explicitly in production.
Until enabled, monitor disk usage of `BACKUP_STORAGE_DIR` (each backup is roughly 200 KB today).

When enabled, it applies only to v1 backup directories, only after a successful RECOVERABLE backup, never before
verification. Defaults: newest recoverable backup per day for 7 days, per ISO week for 4 weeks,
per month for 6 months. A local backup directory is deleted only if **all** hold:

- not the latest recoverable backup; not referenced by an active or recent (7-day) restore request
  (target or emergency backup); not the running backup;
- not an emergency backup within 30 days or among the newest 3;
- not a daily/weekly/monthly representative;
- at least 3 **newer** recoverable backups exist;
- if offsite is configured: this backup is offsite-verified.

Non-recoverable/failed backup leftovers are removed after 14 days. Deletion removes only the files
the pipeline created (anything unexpected in the directory aborts the deletion) and keeps the
database record (`localDeletedAt`, `retentionNote`). Enable only with `BACKUP_RETENTION_ENABLED=true`.

---

## 9. Restore authorization

Real restores are **disabled** unless `BACKUP_RESTORE_ENABLED=true` **and** `DIRECT_URL`,
`RESTORE_HEALTH_CHECK_BASE_URL` and `BETTER_AUTH_SECRET` are configured.

1. SUPER_ADMIN selects a **RECOVERABLE/RESTORE_TESTED** backup (≤ `BACKUP_RESTORE_MAX_AGE_DAYS`, same
   migration list as the live database) and types the confirmation phrase.
2. **Requester gates (checked in the database, not taken from the browser):** the account email must be
   **verified** and deliverable, and the request must come from the SUPER_ADMIN's own unexpired session
   signed in within `BACKUP_RESTORE_SESSION_MAX_AGE_MINUTES` (default 720 = 12 h). Otherwise: sign out,
   sign in again, retry. An administrator changing any account's email (including a SUPER_ADMIN's own)
   resets its verification and is audited (`USER_EMAIL_VERIFICATION_RESET`), so the code can only go to
   an address its owner has proven; self-service email changes are verified by Better Auth before the
   address changes.
3. A restore request is created (only one active request at a time; ≤ 5 requests per SUPER_ADMIN per
   hour, counted in the database). A **code-free alert** ("a restore was requested": who, when, IP,
   browser, backup — no code, no links) goes to `BACKUP_ALERT_EMAILS` and every other active
   SUPER_ADMIN, never the requester. Alert failures are recorded but do not block a recovery.
   Delivery is best-effort per recipient: one rejected address does not stop the others. The outcome
   is logged as `REQUEST_ALERT_SENT` (all delivered) or `REQUEST_ALERT_FAILED` (any failure, or
   `skipped`: `no mailer`, `no other recipients` — e.g. the requester is the only SUPER_ADMIN and
   the only `BACKUP_ALERT_EMAILS` address — or `alert error`) with `recipientsNotified`,
   `recipientsFailed` and `skipped`. Those counts are kept in the external restore log and in the
   `RESTORE_AUTHORIZATION_TRAIL`, which survive a restore. Per-recipient `EmailLog` rows (with
   addresses and SMTP errors) do not survive a full restore, because `EmailLog` is restored data.
4. An 8-digit code is emailed to the requester's verified account address. The email has no links;
   the code is pasted into the Center (database email templates cannot override this message).
5. Only a keyed hash is stored: **v3 = HMAC-SHA256(key derived from `BETTER_AUTH_SECRET`)** over salt,
   code, request, backup, requester, session binding and operation — a leaked row cannot be
   brute-forced offline. The code expires after 10 minutes (the request after 20); attempts are
   consumed atomically before comparison (**max 5 per request**, resends do not reset them; then the
   request is aborted); max 3 sends, 60 s apart; the hash and salt are cleared once used and are never
   returned to the browser. A failed email closes the request instead of blocking restores.
6. After verification the requester has 10 minutes to **Begin restore** from the same session.
   Claiming is a single conditional update — double clicks, other tabs or other SUPER_ADMINs cannot
   start it twice — and takes the restore lock.

Only the requesting SUPER_ADMIN, in the session that created the request, can send/verify codes,
cancel or begin. An active request can be resumed after a browser refresh.

**Authorization trail.** Every request that reaches a final state (completed, failed, rolled back,
aborted, expired, code delivery failed) gets one `RESTORE_AUTHORIZATION_TRAIL` AuditLog record built from
the RestoreRequest row and the external log: times created/sent/verified/claimed/committed, send and
attempt counts, request IPs and the event list — never codes, hashes, salts, session ids or bindings.
It is written **after** the outcome, so a committed restore (which replaces AuditLog with the backup's
copy) keeps it. A later restore to an older backup replaces it again; the external log keeps everything.

---

## 10. Emergency backup and restore procedure

Executed on the application server after the claim (stages are written to the external log
**before** they start):

1. **Preconditions re-checked:** restore enabled/configured, target recoverable, schema version
   matches, target artifact re-verified (SHA-256 etc.).
2. **Emergency backup** (`PRE_RESTORE`) of the current database. It must be a verified SQL
   artifact — RECOVERABLE, or (if the live database is already missing tables) snapshot-consistent
   with application completeness as its only failure. Anything else (failed, JSON-only, corrupt,
   inconsistent) ⇒ **restore does not start**.
3. **Restore — one PostgreSQL transaction:**
   load the dump into `bitoron_restore_stage_<random>` → validate tables/rows/constraints/indexes/
   enums/migrations → refuse if any live application table or standalone sequence is **not in the
   backup** (it would otherwise be dropped with no way back; nothing has been dropped at this point)
   → `LOCK` live application tables → `DROP` them (RESTRICT: any external
   dependency aborts) → move staged enums/sequences/tables into `public` → re-apply live table
   grants → verify exact row counts → write the commit marker on the RestoreRequest → **COMMIT**.
   Bookkeeping tables (`BackupRecord`, `RestoreRequest`, `BackupJobLock`) and their enums are kept
   live. Supabase schemas are untouched.
4. **Atomicity:** PostgreSQL DDL is transactional, so any failure — including a crash or lost
   connection before COMMIT — leaves the database exactly as it was. The commit marker is inside the
   same transaction, so "`restoreCommittedAt` is set" ⇔ "the restore committed". It is the
   transaction's last statement and records `clock_timestamp()` — the actual completion time — not
   `now()`, which PostgreSQL freezes at the transaction's start. `startedAt` is the execution claim time.
5. **Health checks** (§11). All pass ⇒ `COMPLETED`. Any failure ⇒ `RESTORED_HEALTH_CHECK_FAILED`
   (data **was** restored; the emergency backup is the rollback point).
6. External log + AuditLog mirror + alert email.

**Consequences:** everyone must sign in again; data written between the emergency backup and the
restore commit is lost; restoring across a different migration list is refused (restore the matching
application version first).

**Execution environment:** the executor runs inside the application's Node.js process (Hostinger
serves the app through Passenger). If that process is recycled mid-restore (deploy, idle shutdown,
crash), PostgreSQL rolls back the uncommitted transaction and the lapsed lease resolves the request to
`FAILED` — data unchanged. Do not deploy while a restore is running. An operator can resume a request
that was claimed but never started with `npx tsx -r ./scripts/mock-server-only.js scripts/db-restore.ts <requestId>`.

---

## 11. Post-restore health checks

Database connectivity · Prisma model reads (users, accounts, roles, categories, products, variants,
orders, order items, resellers, wallets, wallet transactions, settings) with the application's Prisma
schema · migrations equal the backup and the deployed `prisma/migrations` (when shipped) · required
tables · required enums · constraint and index counts · restored data present (exact counts are
proven inside the transaction; after commit, core tables must hold at least the backup's rows because
the live site may already be writing) · HTTP `GET /api/version` (200, `status: online`),
`/api/auth/get-session` (< 500), `/` (200), `/products` (200) against `RESTORE_HEALTH_CHECK_BASE_URL`
(required; there is no localhost fallback).

---

## 12. Failure states

| RestoreRequest status | Meaning | Application data |
|---|---|---|
| `PENDING_CODE`, `CODE_VERIFIED`, `EXECUTION_CLAIMED`, `EMERGENCY_BACKUP_*`, `RESTORING`, `POST_CHECKS` | In progress | Unchanged until COMMIT |
| `ABORTED` | Cancelled or 3 wrong codes | Unchanged |
| `EXPIRED` | Request or authorization window lapsed | Unchanged |
| `FAILED` | Stopped before commit (see `failureStage`: PRECONDITION, CLAIM, EMERGENCY_BACKUP, RESTORE, CODE_DELIVERY, LEASE) | **Unchanged** |
| `RESTORED_HEALTH_CHECK_FAILED` | Committed; checks failed | **Restored** — investigate now |
| `COMPLETED` | Committed; all checks passed | Restored |
| `UNKNOWN_RECOVERY_REQUIRED` | Committed, but the executor stopped before checks finished | **Restored** — verify manually |

The executor holds a heartbeat lease (120 s). If it disappears, the request is resolved to `FAILED`
(not committed) or `UNKNOWN_RECOVERY_REQUIRED` (committed) automatically.

External log: `<BACKUP_STORAGE_DIR>/restore_log.jsonl` — `REQUEST_CREATED`, `CODE_SENT`,
`CODE_FAILED`, `CODE_VERIFIED`, `EXECUTION_CLAIMED`, `PRECONDITION_FAILED`,
`EMERGENCY_BACKUP_STARTED/COMPLETED/FAILED`, `RESTORE_STARTED`, `RESTORE_ROLLED_BACK`,
`RESTORE_COMMITTED`, `HEALTH_CHECK_RESULT`, `RESTORE_COMPLETED/FAILED`, `EXECUTOR_LEASE_EXPIRED`,
`UNKNOWN_RECOVERY_REQUIRED`. It never contains codes, hashes, session ids or credentials.

---

## 13. Disaster recovery runbook

1. **Stop the damage** (maintenance window / pause deployments). Take a manual workstation `pg_dump`
   if the database is reachable.
2. Open `/admin/backup-recovery`. Pick the newest **RECOVERABLE** backup from before the incident
   (or `RESTORE_TESTED`). If the Center is unavailable, fetch the artifact from `BACKUP_STORAGE_DIR` or
   the SFTP offsite path.
3. Verify it: `npm run db:verify-backup -- <backupId> --root=<dir>` must print `RECOVERABLE`.
4. Restore through the Center (§9–§10). Follow the live progress; read the external log.
5. **If the Center cannot be used** (e.g. the application schema is gone): restore manually into an
   **empty** `public` schema from a trusted workstation with PostgreSQL 17 tools:
   `gunzip -k bitoron_app_<id>.sql.gz && psql --single-transaction -v ON_ERROR_STOP=1 --dbname="<DIRECT_URL>" -f bitoron_app_<id>.sql`
   (the file is plain SQL; `--single-transaction` makes it all-or-nothing). Then run the health checks
   by opening the site and `/api/version`, and compare row counts with `manifest.json`.
6. Record the incident (AuditLog is restored with the data; the external log is canonical).

**Staging rehearsal:** `npm run backup:rehearsal` with `REHEARSAL_DATABASE_URL` (local disposable
database) and `REHEARSAL_BASE_URL` (the app running against it). It performs: backup → independent
verification → trial restore → corrupted-artifact refusal → emergency-backup failure →
mid-transaction failure → simulated disaster (truncate orders, corrupt products, drop a table) → real
restore with health checks → data/schema/application verification. Run it before enabling restore and
after any change to the backup code. A Supabase staging project would additionally prove Supabase
permissions (grants/ownership); it has not been rehearsed there yet.

---

## 14. Production activation (owner approval required)

Each step needs explicit owner approval. Progress:

1. ✅ 2026-09-15 — fresh manual workstation `pg_dump` of production taken and checksummed.
2. ✅ 2026-09-15 — deployed (`main` @ `7f672d4`).
3. ✅ 2026-09-18 — additive migration `20260915120000_backup_recovery_production_grade` applied
   (`npx prisma migrate deploy` via the session endpoint); schema and legacy rows verified read-only.
4. ✅ 2026-09-18 — Hostinger environment: `BACKUP_STORAGE_DIR` (absolute, outside the deploy area — see
   §15), `BACKUP_RETENTION_ENABLED=false`, `BACKUP_RESTORE_ENABLED=false`,
   `BACKUP_RESTORE_TRIAL_ENABLED=false`. Not yet set: `BACKUP_CRON_SECRET`, `BACKUP_ALERT_EMAILS`,
   `HOSTINGER_SFTP_*`, `RESTORE_HEALTH_CHECK_BASE_URL`.
5. ✅ 2026-09-18 — first **Backup Now**: RECOVERABLE (50 tables, 22 migrations); artifact independently
   re-hashed and gzip-tested on the server; directory 0700, files 0600. Offsite: not configured.
6. ⏳ Configure the daily scheduler (§5); confirm **Last scheduled backup** the next day.
7. ⏳ Optional: `BACKUP_RESTORE_TRIAL_ENABLED=true` and run a trial restore on production (rolled back;
   writes temporary objects inside a transaction only).
8. ⏳ Only after the Supabase staging rehearsal (§16): `BACKUP_RESTORE_ENABLED=true`,
   `RESTORE_HEALTH_CHECK_BASE_URL=https://bitoron.bd`, and confirm `DIRECT_URL`.

---

## 15. Hostinger operational notes (observed in production)

- **Each deploy replaces the application directory.** The app runs from a per-deploy build directory
  and only the current build is kept, so the default `<app>/backups` would be deleted by the next
  deploy. `BACKUP_STORAGE_DIR` must be an absolute path in the hosting account's home directory,
  outside the domain/deploy/public areas.
- **Saving environment variables in hPanel triggers a rebuild and redeploy** of `main`. Do not push
  unreviewed commits to `main` before changing variables, or they will go live with the redeploy.
- **The Node process is stopped when idle** and started by the next request. To inspect the running
  environment (names/states only), send one request to `/api/version` first.
- **SSH (port 65002) has been intermittently unreachable** from the operator workstation while HTTPS
  worked. Do not plan time-critical recovery steps that depend on SSH alone.
- The Center's **Backup Now** needs a fully loaded page; a click during page load does nothing. Check
  the history (total count) before clicking again — never click twice to "make sure".

---

## 16. Supabase staging restore rehearsal — plan (not executed)

Restores are proven locally (integration tests G1–G13 and `npm run backup:rehearsal`) but not on
Supabase, where roles, grants, ownership and the pooler differ. This rehearsal must pass before
`BACKUP_RESTORE_ENABLED=true` is ever set in production.

**Owner decisions required first**
1. A separate, disposable Supabase project (same region and PostgreSQL major version as production).
   Never the production project.
2. Test data: synthetic seed data (recommended), or a copy of a production backup — which puts
   customer PII and password hashes into a second project and requires deleting it afterwards.
3. How the tooling may reach a non-local database. `backup-rehearsal.ts` and the integration tests
   refuse every non-local database by design (`scripts/integration-test-db.ts`). A staging mode must
   be a separate, explicit opt-in that refuses the production project reference and host, and that
   requires a marker table created only in the staging project.

**Rehearsal steps (staging only)**
1. `prisma migrate deploy` against the staging session endpoint; create the marker table.
2. Load test data; run the application locally against staging with its own `BACKUP_STORAGE_DIR`,
   `BACKUP_RESTORE_ENABLED=true` and `RESTORE_HEALTH_CHECK_BASE_URL` pointing at that local app.
3. Backup Now → Verify → trial restore → full restore through the Center (email code, emergency
   backup, staged swap, health checks).
4. Simulated disasters as in the local rehearsal: truncated table, corrupted rows, dropped table,
   failure after DROP (must roll back), corrupted artifact (must be refused).
5. Supabase-specific checks after each restore: table owner and grants for `anon`,
   `authenticated`, `service_role` unchanged; no objects left in `bitoron_restore_*` schemas; the
   application reads/writes normally; Supabase-managed schemas untouched.
6. Manual disaster-recovery path (§13 step 5) into an empty staging schema with `psql
   --single-transaction`.
7. Record results here; delete the staging project (and any copied production data).

**Pass criteria:** every step above succeeds, every failure case leaves data unchanged, and grants
match the pre-restore state. Only then request owner approval for production restore capability.
