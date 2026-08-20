# AI Task Board

> Statuses: `Queued` → `Audit` → `Approved` → `In Progress` → `Committed` →
> `Deployed` → `Verified (Production)` / `Blocked`. Update on every transition.

| ID | Title | Status | Agent | Notes |
|---|---|---|---|---|
| BTR-008 | Dynamic Header Helpline | Committed | ZCODE | 2 files, no DB change; awaiting deploy + production verification (record commit hash here after deploy) |
| BTR-009 | Store Identity CMS | Queued | — | Next up. `site_identity_info` SystemSetting `{storeName, tagline, logoUrl}`; replaces localStorage-only fields; audit first, no migration |
| BTR-010 | Real Logo Integration | Queued | — | After BTR-009. `Logo.tsx` optional `logoUrl` prop + Media Library upload path; wordmark fallback |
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
