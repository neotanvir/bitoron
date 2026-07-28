# Production Deployment Checklist & Operations Runbook — Bitoron.bd

This document outlines the step-by-step checklist for deploying **Bitoron.bd** to production (Next.js App Router on Hostinger Web Apps / Vercel with Supabase PostgreSQL).

---

## 📋 Pre-Deployment Checklist

### 1. Environment Variable Audit
Verify all production environment variables are configured in host environment dashboard:

- [ ] `DATABASE_URL` — Supabase Transaction Pooler URL (`Port 6543`, with `?pgbouncer=true&connection_limit=1`)
- [ ] `DIRECT_URL` — Supabase Direct Connection URL (`Port 5432`)
- [ ] `BETTER_AUTH_SECRET` — 32+ character random secret key
- [ ] `BETTER_AUTH_URL` — Canonical site URL (`https://bitoron.bd`)
- [ ] `NODE_ENV` — Set to `production`

---

## 🚀 Step-by-Step Production Deployment Workflow

### Step 1: Database Migration & Schema Sync
Execute versioned Prisma database migrations against Supabase PostgreSQL:
```bash
# Run production database migrations using DIRECT_URL (Port 5432)
npx prisma migrate deploy

# Generate fresh type-safe Prisma client
npx prisma generate
```

### Step 2: Database Seeding (Fresh Deployments Only)
For initial project provisioning, run the automated seed script:
```bash
# Seed default roles, super admin, demo reseller, categories, brands, and initial products
npx prisma db seed
```

### Step 3: Application Build & Type Verification
Validate zero compile-time or linting issues before deployment:
```bash
# Typecheck codebase
npx tsc --noEmit

# Lint codebase
npm run lint

# Compile Next.js production bundle
npm run build
```

### Step 4: Health Check Verification
After deployment finishes, verify server health by requesting the version endpoint:
```bash
curl -I https://bitoron.bd/api/version
```
**Expected Response:** `HTTP/1.1 200 OK` with JSON `{ status: "ok", version: "0.1.0" }`.

---

## 🔄 Emergency Rollback Procedure

If a deployment failure or critical error occurs post-release:

1. **Revert Git Deployment Commit:**
   ```bash
   git checkout main
   git revert HEAD
   git push origin main
   ```
2. **Roll Back Database Schema (if applicable):**
   - If a breaking schema change was introduced, apply the corresponding rollback migration via `DIRECT_URL`.
3. **Purge Edge Cache:**
   - Clear Hostinger / Vercel CDN cache to ensure users do not receive stale HTML bundles.
