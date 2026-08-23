# AI Task Board

> "What exists and what comes next?" — updated at every transition.
> Allowed statuses ONLY: `Queued · Audit · Approved · In Progress ·
> Committed · Deployed · Verified · Blocked`. Active-task detail lives in
> `docs/ai/CURRENT_WORK.md`; history in `docs/ai/CHANGELOG_AI.md`.

| ID | Task | Status | Agent | Notes |
|---|---|---|---|---|
| BTR-008 | Dynamic Header Helpline | Verified | ZCODE | Commit `70322e4`; header+footer from `site_footer_contact_info` |
| BTR-009 | Store Identity CMS | Verified | ZCODE | Commit `ff0acfa`; `site_identity_info` SystemSetting |
| BTR-010 | Real Logo Integration | Verified | ZCODE | Commit `63277b9`; Media Library picker + fallbacks |
| BTR-007.1 | AI Handover Protocol | Verified | ZCODE | Commit `985c444` (2026-08-21); docs-only deploy confirmed via chunk-set change; site HTTP 200 |
| BTR-010.1 | Logo Layout Correction | Verified | ZCODE | Commit `185301b` (2026-08-21). QA 5/5 |
| BTR-011 | Homepage CMS Metadata | Deployed | ZCODE | Commit `a90e30b`; `homepage_section_config` DB setting |
| BTR-013 | Admin Products Table Layout | Deployed | ZCODE | Commit `7b3f01b`; 2-line clamp, min/max width, responsive hide |
| BTR-014 | Category Sidebar Display Limit | Deployed | ZCODE | Commit `66d2be2`; MAX_VISIBLE_CATEGORIES = 8 + More Categories |
| BTR-015 | Order Number Hyphen Removal | Deployed | ZCODE | Commit `759d8de`; format `YYMMDDNNNNN` (e.g. `26081200042`) |
| BTR-033 | Privileged Role Protection | Deployed | AG | Commit `0108ef3`; SUPER_ADMIN role assignment enforcement |
| BTR-034 | Admin Order Location Filter | Deployed | AG | Commit `0fe9354`; District (64) + City/Upazila filters |
| BTR-035 | Security Deposit Review Speed | Deployed | AG | Commit `00b25e8`; Async fire-and-forget SMTP (<200ms latency) |
| BTR-037 | Role Change Email Notification | Deployed | AG | Commit `889fe5c`; Async email dispatch on role change |
| BTR-040 | Admin Account Protection | Deployed | AG | Commit `7751126`; Restricted user suspension/deletion to SUPER_ADMIN |
| BTR-038.1 | EmailTemplate DB Foundation | Deployed | AG | Commit `ba949f2`; Prisma model + seed script (8 templates) |
| BTR-038.2 | Dynamic Template Resolver | Deployed | AG | Commit `7dafae5`; Dynamic token substitution + TS fallback |
| BTR-038.3 | Admin Email Template Panel | Deployed | AG | Commit `2cc70f2`; Admin portal at `/admin/settings/email-templates` |
| BTR-PWDFIX | Password Reset URL Token Injection | Deployed | AG | Commit `5c61991`; Passed `variables: { name, url }` payload to `sendEmail` |
| BTR-012 | Version Endpoint Fix | Deployed | AG | Commit `4875f7a`; Environment fallback chain for `getBuildCommit()` |
| BTR-AUDIT-001 | Same-Day Delivery Setting Fix | Deployed | AG | Commit `e98093d`; Dynamically bound sameDayAvailable toggle to buy box |
| BTR-AUDIT-002 | Email Templates Back Button | Deployed | AG | Commit `347f2da`; Added Back to Settings link to /admin/settings/email-templates |

## Follow-ups (unscheduled)

- `/contact` page hardcoded placeholder phone (`src/app/contact/page.tsx`)
- Populate production testimonials via `/admin/homepage/sec_testimonials`
- Asset-delete protection for settings-held URLs (logo/banners)
- Metadata title via `generateMetadata` (store name)
- Root leftovers cataloged: `Profile_Settings_Improvement_Plan.md`, `_3f5_integrity.json`, `_rbac_readonly_check.mjs`
