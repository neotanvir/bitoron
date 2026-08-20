# AI Changelog

> Append-only log of every change made by an AI agent. One entry per commit.
> Tag the implementing agent: `[ZCODE]`, `[CC]`, `[AG]` (AG = read-only audit,
> normally no entries).

---

## 2026-08-20 — BTR-008 [ZCODE] Connect header helpline with CMS contact setting

- **Agent:** ZCode (audit + implementation)
- **Files:**
  - `src/components/layout/AnnouncementBar.tsx` — optional `phone` prop;
    placeholder `01894-XXXXXXX` fallback; `tel:` link strips spaces
    (footer convention)
  - `src/components/layout/StorefrontFrame.tsx` — passes
    `footerContactInfo?.phone` (server-fetched `site_footer_contact_info`
    SystemSetting) to `AnnouncementBar`
- **Docs added:** `docs/AI_HANDOVER.md`, `docs/ai/CURRENT_WORK.md`,
  `docs/ai/TASK_BOARD.md`, `docs/ai/CHANGELOG_AI.md`
- **Verification:** `npx tsc --noEmit` clean; `eslint` clean on both files
- **Data impact:** none — display-only, reuses existing
  `site_footer_contact_info` row; no migration, no touched
  payment/wallet/order/courier code
- **Hydration safety:** server data → string prop → client component (same
  pattern as the footer fix in 4253353)
