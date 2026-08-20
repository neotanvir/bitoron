# Current Work — Live Pointer

> **Rewrite this entire file at every transition** (protocol §9). One
> active task. No history (→ CHANGELOG_AI.md), no queue (→ TASK_BOARD.md),
> no architecture (→ AI_HANDOVER.md).

**Date:** 2026-08-21
**Branch:** main (synced with origin, HEAD `238497b`; this task uncommitted)

```
Task:            BTR-010.1 — Logo Layout Correction (vertical brand block)
Status:          Committed on main — awaiting OWNER push/deploy command,
                 then production QA battery
Last checkpoint: 2026-08-21
Owner:           ZCode

Implementation:
- src/components/layout/Logo.tsx only (+29/−24): when logoUrl loads, renders
  vertical block (name / image h-6 md:h-7 / tagline, centered); fallback
  (no logo or onError) byte-identical horizontal wordmark; image alt=""
  (decorative — name text adjacent)

Verification:
- tsc clean · eslint clean · npm run build 39/39 pages
- LOCAL PREVIEW (dev server, screenshots in scratch/btr0101-preview/):
  Case 1 logo set → vertical block header+footer, desktop 1440 + mobile
  390 (no overflow, actions intact) ✅
  Case 2 no logo → fallback identical to production wordmark ✅
  Case 3 broken URL → onError horizontal wordmark fallback ✅
- DB RESTORED: logoUrl cleared; local + production verified clean
  (transient: production briefly showed old horizontal image layout during
  the preview window — self-healed, wordmark confirmed after)

Remaining:
- OWNER push command → Hostinger deploy → production QA battery
  (vertical block w/ logo; fallback unchanged; broken-URL safety; mobile)
  → close out board (commit 2 of 2)

Known local-dev note: logout action flaky on localhost (dev cross-origin
auth quirk; production logout works). A localhost superadmin session
remains in the QA browser profile — clear localhost:3000 site data when
convenient.

Next agent: If approved, commit+push per protocol §6 (2-commit max),
run production QA per §5, close out board. Do not start BTR-011 first.
```
