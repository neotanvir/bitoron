# AI Changelog

> Append-only log of every change made by an AI agent. One entry per commit.
> Tag the implementing agent: `[ZCODE]`, `[CC]`, `[AG]` (AG = read-only audit,
> normally no entries).

---

## 2026-08-23 — BTR-AUDIT-002 [AG] Add Back to Settings link on email templates subpage

- **Agent:** Antigravity (AG)
- **Commit:** `347f2da`
- **Files:** `src/app/admin/settings/email-templates/page.tsx`
- **Description:** Added standard `<Link href="/admin/settings"><ArrowLeft /> Back to Settings</Link>` navigation header on `/admin/settings/email-templates`.
- **Verification:** `npx tsc --noEmit` clean, `npm run lint` clean.

---

## 2026-08-23 — BTR-AUDIT-001 [AG] Bind same-day delivery setting dynamically to storefront buy box

- **Agent:** Antigravity (AG)
- **Commit:** `e98093d`
- **Files:**
  - `src/lib/delivery/index.ts` — extended `DeliveryCharges` interface with `sameDayAvailable` & `sameDayEta`
  - `src/lib/delivery/settings.ts` — updated `getDeliveryCharges` & `getDeliveryChargesWithMeta` to read same-day settings from `SystemSetting`
  - `src/app/actions/admin/settingsActions.ts` — updated `updateDeliveryChargesAction` to persist same-day toggle & revalidate product routes
  - `src/components/admin/settings/DeliveryChargesForm.tsx` — added Same-day delivery checkbox toggle & ETA field
  - `src/components/product-details/DeliveryInfo.tsx` — accepts `deliveryCharges` & hides same-day delivery item when disabled
  - `src/components/product-details/PurchasePanel.tsx` & `src/app/products/[slug]/page.tsx` — fetched & passed `deliveryCharges` to buy box
- **Verification:** `npx tsc --noEmit` clean, `npm run lint` clean.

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
