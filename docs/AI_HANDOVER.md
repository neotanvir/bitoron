# Current Work State

Date: 2026-08-20

## Current Branch

main

## Latest Commit

7fd5004 — "Clean up admin settings identity and contact sections"

## Production Status

Healthy. NOTE: `/api/version` reports hardcoded values (`v0.3.0` / `6f784a8`) from
`src/app/api/version/route.ts` — unreliable until BTR-012 lands. The deployed build
is actually newer than those literals (8486da2 + 7fd5004 features are live).

## Active Task

None — BTR-010 verified in production 2026-08-21 (commit `63277b9`).
Next queued: BTR-007.1 (AI Handover Protocol formalization, owner proposal),
then BTR-011 section metadata, BTR-012 version endpoint.

Live status pointer: `docs/ai/CURRENT_WORK.md`; queue:
`docs/ai/TASK_BOARD.md`; per-commit log: `docs/ai/CHANGELOG_AI.md`. Live status pointer: `docs/ai/CURRENT_WORK.md`; queue:
`docs/ai/TASK_BOARD.md`; per-commit log: `docs/ai/CHANGELOG_AI.md`.

- `src/components/layout/AnnouncementBar.tsx` — accepts optional `phone` prop,
  falls back to previous placeholder `01894-XXXXXXX`; `tel:` link strips spaces
  (same convention as footer)
- `src/components/layout/StorefrontFrame.tsx` — passes
  `footerContactInfo?.phone` (server-fetched `site_footer_contact_info`
  SystemSetting) to `AnnouncementBar`

Verification: `tsc --noEmit` clean, `eslint` clean on both files.

## Completed

- Homepage CMS (8486da2) — testimonials/stats/promo-banners persisted as
  SystemSetting JSON; storefront consumes with defaults + null-guard
- StorefrontFrame hydration fix (4253353)
- Admin settings identity/contact card merge (7fd5004)
- Structured reseller withdrawal payment details (5b346a0)
- Withdrawal approval double-counting fix (4f24d3d)
- Live visual QA report: `Bitoron_Live_Visual_QA_Report.md` (+ screenshots in
  `scratch/visual-qa-2026-08-20/`). Known-stale findings flagged for amendment:
  the "stale deploy / 114 commits behind" meta-finding and VQA-001
  (empty testimonials) — see audit verification notes below.

## Pending (approved order)

1. BTR-009 — Real Store Identity CMS (`site_identity_info` SystemSetting:
   storeName, tagline, logoUrl; no migration)
2. BTR-010 — Real Logo Integration (Logo.tsx optional logoUrl prop +
   Media Library upload path; fallback to current wordmark)
3. BTR-011 — Homepage CMS section metadata (title/subtitle/visibility/order)
   moved from localStorage `bitoron.admin.v5` into SystemSetting
4. BTR-012 — `/api/version` reports real commit (build-time env or
   `git rev-parse HEAD`)

## Architecture Notes (from 2026-08-20 audit verification)

- Settings persistence: `SystemSetting` key-value JSON table
  (`prisma/schema.prisma:1028`), lazily upserted by admin saves — no migration
  needed for new keys
- Existing keys: `site_footer_contact_info`, `homepage_testimonials`,
  `homepage_statistics`, `homepage_promo_banners`,
  `homepage_sec_featured_categories`, `delivery_charges`,
  `reseller_default_security_deposit`, `reseller_profit_clearance_days`,
  `order_notification_receiver_emails`
- Admin mock store `bitoron.admin.v5` (localStorage) still backs: store
  identity fields, homepage section metadata (title/visibility/order/schedule),
  social links, currency — none consumed by the storefront
- Footer contact flow: `layout.tsx` → `getSiteFooterContactInfo()` →
  `StorefrontFrame` → `SiteFooter` (and now `AnnouncementBar`)
- `/contact` page still has its own hardcoded placeholder phone
  (`src/app/contact/page.tsx`) — candidate follow-up

## Rules

Do not modify without approval:

- Payment
- Wallet
- Courier
- Order ledger

Also: no database migration unless absolutely required; prefer SystemSetting
JSON storage. Do not commit/push/deploy without the owner's instruction.
