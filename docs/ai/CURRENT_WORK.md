# Current Work — Live Pointer

> **Rewrite this entire file at every transition** (protocol §9). One
> active task. No history (→ CHANGELOG_AI.md), no queue (→ TASK_BOARD.md),
> no architecture (→ AI_HANDOVER.md).

**Date:** 2026-08-23
**Branch:** main (synced with origin, HEAD `347f2da`)

```text
Task:            Final Production Readiness & Confirmed Bug Fixes
Status:          Committed & Pushed to main — Hostinger auto-deploy active
Last checkpoint: 2026-08-23
Owner:           Antigravity (AG)

Completed Bug Fixes Summary:
1. BTR-AUDIT-001 (High): Dynamically bound same-day delivery setting to storefront buy box (DeliveryInfo.tsx). When admin toggles same-day delivery OFF, storefront correctly hides same-day delivery line. (Commit e98093d)
2. BTR-AUDIT-002 (Low): Added "Back to Settings" navigation link on /admin/settings/email-templates page. (Commit 347f2da)

Version Endpoint (/api/version):
- Resolved commit SHA via environment fallback chain in src/lib/buildInfo.ts.
```
