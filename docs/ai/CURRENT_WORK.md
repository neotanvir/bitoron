# Current Work — Live Pointer

> **Rewrite this entire file at every transition** (protocol §9). One
> active task. No history (→ CHANGELOG_AI.md), no queue (→ TASK_BOARD.md),
> no architecture (→ AI_HANDOVER.md).

**Date:** 2026-08-21
**Branch:** main (synced with origin, HEAD `f98794d`; BTR-011 + BTR-013 both uncommitted)

```
Task:            BTR-011 — Homepage CMS Section Metadata → SystemSetting
Status:          Committed on main — awaiting OWNER push/deploy command,
                 then production QA. NOT pushed.
Last checkpoint: 2026-08-21
Owner:           ZCode

GATE 2 verifications passed:
1. Hidden sections skip data fetching (page.tsx gates rail/category
   fetches on config; below-the-fold sections self-fetch only if rendered)
2. Storefront + admin read ONLY the DB config — zero references to
   bitoron.admin.v5 outside admin content editors
3. Danger Zone reset = localStorage clear + mock re-seed only; DB rows
   untouched (copy updated to say so)
4. Commit file set contains no forbidden-zone files

PARKED at their own GATE 2 (uncommitted, keep as separate commits):
- BTR-013 (ProductTable.tsx + DataTable.tsx additions — deviation flagged)
- BTR-014 (CategorySidebar.tsx display limit)
- BTR-015 (orderNumber.ts hyphen removal)

Next agent: After OWNER push command → deploy → QA (no-config fallback
byte-identical; toggle/reorder/title live; unsupported badge; restore —
NO homepage_section_config row exists in production yet, keep it that way
after QA).
```
