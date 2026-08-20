# Current Work — Live Pointer

> This file always points at the SINGLE active task. Update it at every
> transition (start / commit / deploy / verify / hand off). History goes in
> `CHANGELOG_AI.md`; the full queue lives in `TASK_BOARD.md`.

**Date:** 2026-08-20
**Branch:** main
**Active task:** BTR-008 — Dynamic Header Helpline Integration

## Status

**BTR-010 — Committed on main, awaiting push/deploy + production QA.**

- Commit includes 4 implementation files + docs; rendering via
  `next/image unoptimized`, two-layer fallback (empty URL → wordmark,
  onError → wordmark), Media Library picker in settings
- Verified: `tsc --noEmit` clean · `npm run lint` clean · `npm run build`
  full pass; bundle comparison vs baseline: storefront `/` unchanged
  (187 kB First Load), only `/admin/settings` +4.4 kB (picker import)
- Next action: push on owner approval → deploy → 5-step production QA
  (fallback unchanged → select image → persistence → broken URL safety →
  mobile)

## Next planned task

BTR-009 — Store Identity CMS (`site_identity_info` SystemSetting).
Start with read-only audit; do not edit code before approval.

## Post-deploy verification steps (production QA)

1. Open https://bitoron.bd — header helpline and footer show the same number
   (`+880 1614400209` from the current DB row)
2. `/admin/settings` → change Support Phone → Save → homepage refresh →
   BOTH header and footer update
3. Record commit hash + "Verified: Production" in `TASK_BOARD.md`

## Next up (do not start without approval)

BTR-009 — Store Identity CMS (`site_identity_info` SystemSetting)
