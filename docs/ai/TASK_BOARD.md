# AI Task Board

> Statuses: `Queued` → `Audit` → `Approved` → `In Progress` → `Committed` →
> `Deployed` → `Verified (Production)` / `Blocked`. Update on every transition.

| ID | Title | Status | Agent | Notes |
|---|---|---|---|---|
| BTR-008 | Dynamic Header Helpline | Verified (Production) | ZCODE | Commit `70322e4` (pushed with `386a58f`). QA 2026-08-20: header + footer render `+880 1614400209`; admin phone change `01700000000` updated BOTH surfaces instantly; original restored and re-verified |
| BTR-009 | Store Identity CMS | Verified (Production) | ZCODE | Commit `ff0acfa` (pushed 2026-08-21). QA: fallback rendering pixel-identical pre-save; save of test name/tagline updated header+footer logo instantly; values persisted across full reload (DB, not localStorage); originals restored; two-tone `.BD` suffix preserved |
| BTR-010 | Real Logo Integration | Verified (Production) | ZCODE | Commit `63277b9` (pushed 2026-08-21). QA: all 5 tests passed — fallback unchanged pre-configure; Media Library select → image in header+footer with correct sizing; persisted across reload; broken URL → onError wordmark fallback (verified live); mobile 390 no overflow + actions intact; logo removed after test, wordmark restored |
| BTR-011 | Homepage CMS Section Metadata | Queued | — | Move title/subtitle/visibility/order from localStorage `bitoron.admin.v5` into SystemSetting JSON |
| BTR-012 | Version Endpoint Fix | Queued | — | `/api/version` hardcodes `v0.3.0/6f784a8`; report real commit (build-time env or `git rev-parse HEAD`) |

## Follow-ups (not yet scheduled)

- Amend two stale findings in `Bitoron_Live_Visual_QA_Report.md` (retracted
  "stale deploy" meta-finding; VQA-001 empty testimonials) — approved in
  principle, awaiting go-ahead
- `/contact` page hardcoded placeholder phone (`src/app/contact/page.tsx`)
- Production testimonials: save real content via
  `/admin/homepage/sec_testimonials` (DB row currently absent; storefront
  shows 3 defaults)
