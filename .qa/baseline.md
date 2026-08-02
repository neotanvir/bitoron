# QA Baseline — Bitoron.bd

> The single source of truth for "what was last approved." Every review
> compares the current tree against the HEAD recorded here. Updated only
> after a review returns **PASS** and the change is merged.

## Last Approved Baseline

| Field | Value |
|---|---|
| **Branch** | `main` |
| **HEAD commit** | `add331fcab0990b1f8d1e4be358d9933b7a1ec44` |
| **Subject** | `chore: ignore local database backup files` |
| **Author / Date** | neotanvir / 2026-08-02 |
| **Set on** | 2026-08-03 (initial baseline) |

## Approved working-tree state (pending commit)

AG Phase-1 referral/commission removal — **PASSED review 2026-08-03**, awaiting commit/merge:
- 34 files changed (153 insertions, 779 deletions)
- Deleted: `CommissionService.ts`, `PrismaCommissionRepository.ts`, `useReferralTracker.ts`
- Cleaned: dead import in `marketplaceIntegration.test.ts` (the prior blocker)
- `tsc --noEmit` exit 0 · `npm run build` exit 0 · `npm run lint` exit 0
- Schema unchanged; `referralNumber` + `model CommissionRecord` intact; no new migration
- UI terminology verified: "Reseller Code", "Available Profit", "Your Marketing Link"

**When committed:** update HEAD commit above to the new SHA and remove this section.

## How to use this file

1. A review is **PASS** only if `git diff <HEAD> --stat` accounts for every
   changed file and `tsc --noEmit` + `npm run lint` are both clean.
2. After merge of a passed review, update the HEAD commit above and re-snapshot
   the occurrence counts below.
3. Never edit this file to "fix" a failing review — fix the code.

## Snapshot: occurrence counts (at baseline HEAD)

Counts are over `src/` only (excludes `node_modules`, `.next`, schema, tests).

| Term | Files |
|---|---|
| `referral` (UI) | 14 |
| `commission` (UI) | 21 |
| `referralNumber` | 8 |
| `CommissionService` | 1 |
| `useReferralTracker` | 1 |
| `CommissionType` / `commissionType` / `commissionValue` | 2 each |

## Snapshot: schema invariants (must not change without explicit migration)

- `referralNumber String? @unique` — `prisma/schema.prisma:682`
- `@@index([referralNumber])` — `prisma/schema.prisma:702`
- `model CommissionRecord` — `prisma/schema.prisma:895`
- Active migrations: only `20260729193139_init`
- `output: "standalone"` in `next.config.ts` (causes a benign local Windows
  copyfile error during `npm run build`; does NOT affect Hostinger Linux builds)

## Snapshot: files known to import soon-to-change modules

- `src/lib/test/marketplaceIntegration.test.ts:4` → `@/lib/finance/CommissionService`
- `src/components/checkout/CheckoutClient.tsx:6` → `@/lib/hooks/useReferralTracker` *(cleaned by AG Phase-1)*
