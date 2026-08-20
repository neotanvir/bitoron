# Current Work — Live Pointer

> This file always points at the SINGLE active task. Update it at every
> transition (start / commit / deploy / verify / hand off). History goes in
> `CHANGELOG_AI.md`; the full queue lives in `TASK_BOARD.md`.

**Date:** 2026-08-20
**Branch:** main
**Active task:** BTR-008 — Dynamic Header Helpline Integration

## Status

**BTR-009 — Committed on main, awaiting push/deploy + production QA.**

- 14 files in the commit (10 implementation + 4 docs), +155/−40 code
- Scope: `site_identity_info` SystemSetting (getter/setter), protected
  `updateSiteIdentityAction` (validation + audit log + revalidate), admin
  form replacing localStorage-bound fields, storefront name/tagline via the
  server → `StorefrontFrame` → `Logo` pattern with current text as fallback
- Verified: `tsc --noEmit` clean · `npm run lint` clean · `npm run build`
  full pass (39/39 pages)
- Next action: push `main` on owner command → production QA (change store
  name/tagline in `/admin/settings`, verify header/footer Logo updates,
  restore) → record commit hash + "Verified: Production" in TASK_BOARD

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
