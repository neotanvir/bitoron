# AI Task Board

> Statuses: `Queued` → `Audit` → `Approved` → `In Progress` → `Committed` →
> `Deployed` → `Verified (Production)` / `Blocked`. Update on every transition.

| ID | Title | Status | Agent | Notes |
|---|---|---|---|---|
| BTR-008 | Dynamic Header Helpline | Verified (Production) | ZCODE | Commit `70322e4` (pushed with `386a58f`). QA 2026-08-20: header + footer render `+880 1614400209`; admin phone change `01700000000` updated BOTH surfaces instantly; original restored and re-verified |
| BTR-009 | Store Identity CMS | Verified (Production) | ZCODE | Commit `ff0acfa` (pushed 2026-08-21). QA: fallback rendering pixel-identical pre-save; save of test name/tagline updated header+footer logo instantly; values persisted across full reload (DB, not localStorage); originals restored; two-tone `.BD` suffix preserved |
| BTR-010 | Real Logo Integration | Committed — awaiting deploy + production QA | ZCODE | 4 impl files + docs; no DB/backend change; storefront bundle unchanged (verified vs baseline); only /admin/settings +4.4 kB |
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
