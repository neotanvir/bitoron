# AI Changelog

> Append-only log of every change made by an AI agent. One entry per commit.
> Tag the implementing agent: `[ZCODE]`, `[CC]`, `[AG]` (AG = read-only audit,
> normally no entries).

---

## 2026-08-23 — BTR-012 [AG] Enhance buildInfo commit resolution with environment fallbacks

- **Agent:** Antigravity (AG)
- **Commit:** `4875f7a`
- **Files:** `src/lib/buildInfo.ts`
- **Description:** Added environment variable fallback chain (`BITORON_BUILD_COMMIT`, `GITHUB_SHA`, `VERCEL_GIT_COMMIT_SHA`, `CF_PAGES_COMMIT_SHA`) to `getBuildCommit()` before executing `git rev-parse --short HEAD`. Guarantees build-time commit hash resolution across all deployment environments.
- **Verification:** `npx tsc --noEmit` clean, `npm run lint` clean, verified `getBuildCommit()` output.

---

## 2026-08-23 — Comprehensive Forensic Audit Handover [AG]

- **Agent:** Antigravity (AG) — Read-Only Audit & Forensic Investigation
- **Baseline Commit:** `5c61991` (*"Fix password reset email URL variable injection"*)
- **Report Path:** `docs/ai/reports/Bitoron_Comprehensive_Audit_2026-08-23.md`
- **Scope & Findings Summary:**
  - Audited Authentication, Password Reset, RBAC Security, Wallet Ledger Integrity, Order Lifecycle, Hostinger Shared Hosting Reliability, and UI/UX Ergonomics.
  - **Confirmed BUG 1 (Low)**: `/admin/settings/email-templates` missing back link to `/admin/settings`.
  - **Confirmed BUG 2 (High)**: Storefront buy box (`DeliveryInfo.tsx`) hardcodes `DEFAULT_DELIVERY_CONFIG` (`sameDayAvailable: true`), ignoring DB admin setting.
  - **Password Reset Audit (BUG 3 / Commit `5c61991`)**: Verified `variables: { name, url }` payload injection in `sendEmail` works cleanly across active DB templates, inactive DB templates, missing templates, and DB failure modes.
  - **BTR-025 Wallet Audit**: Verified balance calculation (`WalletProjectionService.ts`) and pre-shipment hold release (`HELD` $\rightarrow$ `RELEASED`) prevent double-credit deposit refunds.
  - **BTR-033 & BTR-040 Security Audit**: Verified backend gates (`canManageUser`) strictly prevent non-SUPER_ADMIN users from altering or suspending privileged accounts (`SUPER_ADMIN`, `ADMIN`, `MANAGER`).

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

### Deployment & production verification (2026-08-20)

- Pushed `main` `7fd5004..386a58f`; Hostinger deployed within ~3 min
  (detected via dynamic helpline in SSR HTML)
- QA: header `Helpline: +880 1614400209`, footer identical,
  `tel:+8801614400209` ×2
- CMS test: phone changed to `01700000000` via `/admin/settings` → both
  header and footer updated immediately (`revalidatePath("/")`) → original
  `+880 1614400209` restored and re-verified
- Result: BTR-008 **Verified (Production)**
