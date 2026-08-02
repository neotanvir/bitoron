# Regression Checklist — Bitoron.bd

> Permanent checklist of bugs and regressions discovered in production or
> review. Every item here came from a real failure. Each new bug gets added
> as a checklist item so the same class of issue is never shipped again.
>
> Owned by the QA Lead. Append-only — never delete an item; mark it
> `[REGRESSION]` if it re-occurs after being added.

---

## Server Components / React boundaries

- [ ] **No Server Component passes a function prop into a Client Component subtree.**
  - Origin: `/admin/reviews` crashed with `Error: Event handlers cannot be passed to Client Component props {onClick: function onClick...}`. `DataTable` (Server Component) attached `<tr onClick={...}>` unconditionally and rendered inside client `AdminShell`, forcing serialization across the RSC boundary.
  - Check: for any `onClick`/`onChange`/`onRowClick`/`cell` render-prop in a file without `"use client"`, confirm the handler is conditional or the component is marked client.
  - Files to watch: `src/components/admin/DataTable.tsx`, any presentational table rendered inside `AdminShell`/`AdminStoreProvider`.

- [ ] **Build output contains no hidden warnings beyond the known benign ones.**
  - Known-benign on local Windows: `output: "standalone"` causes `ENOENT _ssgManifest.js` / `routes-manifest copyfile` during `npm run build` due to antivirus. Does NOT reproduce on Hostinger Linux. Treat compile + typecheck + static-page stages as the real signal.

## Auth / client configuration

- [ ] **No client bundle has `http://localhost:3000` baked in as a base URL.**
  - Origin: production login showed "Failed to fetch" because `betterAuthClient.ts` set `baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"` and `NEXT_PUBLIC_APP_URL` was unset at build time, inlining localhost into the client chunk.
  - Check: `grep -r "localhost:3000" .next/static/chunks/` returns nothing after build.
  - File: `src/lib/auth/betterAuthClient.ts`.

- [ ] **`NEXT_PUBLIC_*` env vars consumed by client code are set at build time on Hostinger.**
  - Origin: same as above. Build-time inlining means server-side env changes don't retroactively fix client bundles — a redeploy is required.

## Prisma / database connections

- [ ] **Any `Promise.all` of Prisma queries is safe under the configured `connection_limit`.**
  - Origin: `/admin` dashboard crashed with `PrismaClientKnownRequestError: Timed out fetching a new connection from the connection pool (connection limit: 1)` because 7 metrics queries ran in parallel against Supabase pooler `connection_limit=1`.
  - Current prod config: `connection_limit=5&pool_timeout=60` (raised from 1). Parallel queries are safe under this value.
  - Check: if env is ever reverted to `connection_limit=1`, any `Promise.all` of Prisma queries MUST be converted back to sequential `await`s, or the dashboard crash returns.
  - Files: `src/app/actions/admin/dashboardActions.ts`, `src/app/admin/page.tsx`.

- [ ] **Env var changes that affect the Prisma singleton require an app restart.**
  - The singleton in `src/lib/prisma.ts` reads `DATABASE_URL` once at process start. Editing `.builds/config/.env` alone does nothing without touching `.builds/current/nodejs/tmp/restart.txt`.

## Dead code / imports after removals

- [ ] **When a module is deleted, grep for every importer before declaring done.**
  - Origin: AG Phase-1 deleted `CommissionService.ts` but left `src/lib/test/marketplaceIntegration.test.ts:4` importing it → `tsc --noEmit` fails (`TS2307`). `npm run build` passed only because Next.js skips `.test.ts` files — a false sense of green.
  - Check: for any deleted file, run `git grep -n "<module path>"` across `src/` and confirm zero importers, INCLUDING test files.

- [ ] **Review `tsc --noEmit`, not just `npm run build.**
  - Next.js build does not type-check `*.test.ts` files. `tsc` does. Only `tsc` catches dead test imports.

## Schema / migration integrity

- [ ] **`prisma/schema.prisma` changes must ship with a migration.**
  - Check: `git status --short prisma/migrations/` — if schema changed but no new migration dir appears, flag it.
  - Current baseline: only `20260729193139_init`. Any schema field rename (e.g. the planned `referralNumber` → `resellerCode`) MUST be accompanied by a new migration or it will diverge from prod.

- [ ] **Models marked "keep / migrate later" are not silently deleted.**
  - Example: `CommissionRecord` was decided to be retained (renamed later), not removed in Phase-1. Verify `grep "model CommissionRecord" prisma/schema.prisma` still returns a hit after any refactor touching finance.

## Deployment / branch hygiene

- [ ] **Hostinger auto-deploys `origin/main` only.**
  - Code merged to other branches (`integration/*`, feature) does NOT reach prod until fast-forwarded into `main` and pushed.
  - Before declaring "deployed": confirm `cat ~/domains/bitoron.bd/.builds/last-source/.git/HEAD` on the server matches the pushed `main` SHA.

- [ ] **The `/api/version` route hardcodes its version/commit — do not trust it as a deploy marker.**
  - It returns a static `v0.4.0 / bc5cb72` literal. Use `.builds/last-source/.git/HEAD` or `git rev-parse` for real deploy verification.

## Performance regressions

- [ ] **Storefront pages that hit the DB on every request are cached or flagged.**
  - Origin: `/categories` was 0.75s (vs `/products` 0.05s) because it was the only storefront page doing a live Supabase round-trip, and ISR (`revalidate=60`) was silently disabled by the root layout reading `headers()` for auth.
  - Check: any new storefront page calling a service/repository should either (a) use the TTL-cache pattern (see `catalogService.getAllCategories`) or (b) be explicitly noted as accepting the RTT cost.
  - Remember: reading `cookies()`/`headers()` anywhere in the layout chain opts the whole tree into dynamic rendering and disables ISR.

## UI / styling

- [ ] **Buttons must not combine two same-specificity Tailwind text-color utilities.**
  - Origin: "Request Withdrawal" button text was invisible — `variant="primary"` (`text-white`) collided with explicit `text-ink-900` in `className`. Whichever is generated later in the CSS wins, unpredictably.
  - Check: if a `<Button>` passes an explicit `text-*` color, confirm it does not collide with the chosen `variant`'s text color. Prefer using the correct semantic `variant` over overriding.

---

## Change log

- **2026-08-03** — Initial checklist seeded from session bugs: RSC onClick serialization, localhost-baked auth client, Prisma pool exhaustion, dead test import, schema-integrity discipline, deploy-branch tracking, category-page RTT, button color collision.
- **2026-08-03** — AG Phase-1 (referral/commission removal) reviewed: **PASS**. Confirmed checklist item 5 (dead imports incl. `.test.ts`) caught the blocker pre-fix; the same item then confirmed the fix. Checklist proved its value on first real cycle.
