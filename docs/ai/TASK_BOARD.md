# AI Task Board

> "What exists and what comes next?" — updated at every transition.
> Allowed statuses ONLY: `Queued · Audit · Approved · In Progress ·
> Committed · Deployed · Verified · Blocked`. Active-task detail lives in
> `docs/ai/CURRENT_WORK.md`; history in `docs/ai/CHANGELOG_AI.md`.

| ID | Task | Status | Agent | Notes |
|---|---|---|---|---|
| BTR-039 | Order Email Template Variable Bug Fix | Verified | Antigravity | Added variables dict to sendEmail() calls across OrderNotificationService, orderActions, roleActions, settingsActions, betterAuth; all order email fields populated. |
| BTR-008 | Dynamic Header Helpline | Verified | ZCODE | Commit `70322e4`; header+footer from `site_footer_contact_info` |
| BTR-009 | Store Identity CMS | Verified | ZCODE | Commit `ff0acfa`; `site_identity_info` SystemSetting |
| BTR-010 | Real Logo Integration | Verified | ZCODE | Commit `63277b9`; Media Library picker + fallbacks |
| BTR-007.1 | AI Handover Protocol | Verified | ZCODE | Commit `985c444` (2026-08-21); docs-only deploy confirmed via chunk-set change; site HTTP 200 |
| BTR-007.2 | Repository Cleanup | Queued | — | OWNER-approved follow-up: root leftovers (`Profile_Settings_Improvement_Plan.md`, `_3f5_integrity.json`, `_rbac_readonly_check.mjs`), `AI_START_HERE.md` root entry point |
| BTR-010.1 | Logo Layout Correction | Verified | ZCODE | Commit `185301b` (2026-08-21). QA 5/5: vertical block w/ logo (header+footer, desktop+390), fallback unchanged, broken-URL onError fallback, mobile clean; owner uploaded a real logo mid-QA (preserved); admin logged out |
| BTR-011 | Homepage CMS Section Metadata | Committed | ZCODE | Phase A committed (incl. GATE 2 verifications: fetch-skip, localStorage cannot override DB, reset scope clean, no forbidden files); awaiting push/deploy + production QA |
| BTR-013 | Admin Products Table Layout | In Progress | ZCODE | Implemented (uncommitted): 2-line title clamp, Product column min/max width, 3-tier responsive columns (always/md/lg); required small backward-compatible DataTable.tsx additions (`hideBelow`, column `className`) — flagged for review; awaiting GATE 2 |
| BTR-014 | Category Sidebar Display Limit | In Progress | ZCODE | Implemented (uncommitted): UI-only cap `MAX_VISIBLE_CATEGORIES = 8`; "More Categories" entry always kept (it is the last item of the data array — extracted, not sliced away); data source untouched; awaiting GATE 2 |
| BTR-015 | Order Number Hyphen Removal | In Progress | ZCODE | Implemented (uncommitted): `orderNumber.ts` returns `YYMMDDNNNNN` (doc comment updated); schema/orders/courier/invoices/emails/search/display untouched; 3 stale format comments exist in OTHER files (out of allowed scope — flagged); awaiting GATE 2 |
| BTR-012 | Version Endpoint Fix | Queued | — | `/api/version` hardcodes v0.3.0/6f784a8; report real commit (build-time env or `git rev-parse HEAD`); also fixes deploy detection |

## Follow-ups (unscheduled)

- `/contact` page hardcoded placeholder phone (`src/app/contact/page.tsx`)
- Populate production testimonials via `/admin/homepage/sec_testimonials`
- Asset-delete protection for settings-held URLs (logo/banners)
- Metadata title via `generateMetadata` (store name)
- Root leftovers awaiting OWNER decision: `Profile_Settings_Improvement_Plan.md`, `_3f5_integrity.json`, `_rbac_readonly_check.mjs`
