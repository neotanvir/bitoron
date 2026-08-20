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

### Deployment & production verification (2026-08-20)

- Pushed `main` `7fd5004..386a58f`; Hostinger deployed within ~3 min
  (detected via dynamic helpline in SSR HTML)
- QA: header `Helpline: +880 1614400209`, footer identical,
  `tel:+8801614400209` ×2
- CMS test: phone changed to `01700000000` via `/admin/settings` → both
  header and footer updated immediately (`revalidatePath("/")`) → original
  `+880 1614400209` restored and re-verified
- Result: BTR-008 **Verified (Production)**

---

## 2026-08-20 — BTR-009 [ZCODE] Persist store identity in database-backed settings

- **Agent:** ZCode (audit + implementation)
- **Implementation files:**
  - `src/lib/homepage/cmsSettings.ts` — `SiteIdentityInfo`
    `{storeName, tagline, logoUrl?}`, defaults, safe getter with fallback,
    trim + upsert setter (new `site_identity_info` SystemSetting row,
    lazily created on first save)
  - `src/app/actions/admin/settingsActions.ts` — `updateSiteIdentityAction`:
    `requireRole(["ADMIN","SUPER_ADMIN"])`, storeName validation,
    `SITE_IDENTITY_UPDATED` audit log, `revalidatePath("/")` +
    `/admin/settings`
  - `src/components/admin/settings/SiteIdentityForm.tsx` (new) —
    prop-driven form, pending state, toast feedback, "Save Store Identity"
  - `src/components/admin/settings/SettingsManager.tsx` — the three
    localStorage-bound identity fields replaced by the server-backed form;
    all other settings cards untouched
  - `src/app/admin/settings/page.tsx` — server-side identity fetch via the
    existing `Promise.all`
  - `src/app/layout.tsx`, `StorefrontFrame.tsx`, `SiteHeader.tsx`,
    `SiteFooter.tsx`, `Logo.tsx` — storefront name/tagline via the
    server → frame → Logo prop pattern; current text kept as fallback;
    `.BD`-suffix two-tone preserved by splitting on the last dot
- **Out of scope (deferred):** logo image rendering (BTR-010), metadata
  title via `generateMetadata`, other mock-store settings
- **Verification:** `tsc --noEmit` clean; `npm run lint` clean;
  `npm run build` full pass incl. 39/39 static pages
- **Data impact:** none at commit time — no migration, no existing row
  modified; display-only consumption with safe fallbacks until first save

### Deployment & production verification (2026-08-21)

- Final commit `ff0acfa` (amended pre-push: default store name cased
  `BITORON.BD` so the no-row fallback renders exactly like the old static
  logo); pushed `bba528f..ff0acfa`; deployed in ~2.5 min
- QA: fallback rendering pixel-identical (BITORON + orange .BD, tagline,
  BTR-008 helpline intact); saved test identity "BTR QA Test Shop" /
  "QA Tagline Check" → header + footer logo updated instantly; full page
  reload kept values (DB persistence — the localStorage bug is fixed);
  plain names render without the two-tone suffix as designed; originals
  restored and re-verified; admin session logged out after testing
- Result: BTR-009 **Verified (Production)**

---

## 2026-08-21 — BTR-010 [ZCODE] Add media-based logo integration with fallback

- **Agent:** ZCode (audit + implementation)
- **Files:**
  - `src/components/layout/Logo.tsx` — optional `logoUrl` prop; renders
    `<Image unoptimized priority>` at `h-9 md:h-10 w-auto max-w-[140px]
    object-contain`; two-layer fallback: empty URL → wordmark, load error
    (`onError`) → wordmark; explicit `"use client"` (state for error
    fallback; component already lived inside the client chrome graph)
  - `src/components/layout/SiteHeader.tsx`, `SiteFooter.tsx` — one-line
    `logoUrl={identity?.logoUrl}` passes
  - `src/components/admin/settings/SiteIdentityForm.tsx` — "Select from
    Media Library" via existing `MediaLibraryModal` (TestimonialsEditor
    pattern), live preview, "Remove" button, manual URL field retained
- **Verification:** tsc/lint/build clean (39/39 pages); bundle compared
  against stashed baseline: storefront `/` First Load JS unchanged
  (187 kB), only `/admin/settings` +4.4 kB (picker import)
- **Data impact:** none — consumes the existing `site_identity_info.logoUrl`
  (BTR-009); uploads go through the existing action to `bitoron/media`

### Deployment & production verification (2026-08-21)

- Pushed `ae8c46f..63277b9`; deployed; bundle verified vs stashed-baseline
  build: storefront `/` First Load JS unchanged (187 kB), only
  `/admin/settings` +4.4 kB (picker import); `Logo.tsx` was already inside
  the client chrome graph (`StorefrontFrame`), so `"use client"` changed no
  boundary
- QA 5/5: (1) no-logo fallback byte-identical; (2) Media Library select →
  `<img alt="BITORON.BD" class="h-9 w-auto max-w-[140px] object-contain
  md:h-10">` in header AND footer, wordmark replaced; (3) persisted across
  full reload (DB); (4) broken Cloudinary URL → `onError` swapped to
  wordmark live, broken img purged from DOM; (5) mobile 390 — no horizontal
  overflow, all header actions usable
- Logo removed after testing (empty `logoUrl`), wordmark restored and
  re-verified; admin session logged out
- Result: BTR-010 **Verified (Production)**

---

## 2026-08-21 — BTR-007.1 [ZCODE] Formalize AI agent handover protocol

- **Agent:** ZCode (audit + implementation)
- **Deliverables:**
  - `docs/ai/PROTOCOL.md` (new) — agent roles, mandatory workflow with two
    OWNER gates, verification requirements, max-two-commit rule, production
    QA standard (incl. restore-after-test + deploy detection),
    token-exhaustion checkpoint format, document responsibility matrix
  - `docs/ai/CURRENT_WORK.md` — rewritten as single-task whole-file-rewrite
    template (was drift-accumulated across BTR-008→010: stale BTR-008
    header, duplicate sections)
  - `docs/AI_HANDOVER.md` — reduced to architecture/security/decisions only
    (stale task-status sections removed; queue ownership moved to
    TASK_BOARD)
  - `docs/ai/TASK_BOARD.md` — statuses normalized to canonical list
  - `.gitignore` — `scratch/` excluded (AI QA artifacts)
  - 19 root-level audit/plan reports relocated to `docs/ai/reports/`
    (6 tracked via `git mv`, 13 untracked moved);
    `Bitoron_Live_Visual_QA_Report.md` received the previously flagged
    retraction addendum (stale-build meta-finding + VQA-001)
- **Verification:** docs-only change — reference integrity checked (files
  referenced by PROTOCOL.md exist); code untouched (no tsc/lint/build
  impact); `git status` shows only the intended moves/edits
- **Data impact:** none (documentation and file moves only)
- **Root leftovers for OWNER decision:** `Profile_Settings_Improvement_Plan.md`,
  `_3f5_integrity.json`, `_rbac_readonly_check.mjs` (outside approved
  Bitoron_* move scope)

### Deployment & verification (2026-08-21)

- Pushed `06351ae..985c444`; Hostinger deploy confirmed in ~2 min via
  standard chunk-set detection (protocol §5); homepage HTTP 200
- Docs-only change — no production QA battery required beyond health +
  deploy confirmation; OWNER reviewed the diff at GATE 2 before commit
- Follow-ups registered: BTR-007.2 Repository Cleanup (root leftovers +
  `AI_START_HERE.md` entry point) queued on the board
- Result: BTR-007.1 **Verified**

---

## 2026-08-21 — BTR-010.1 [ZCODE] Render logo as vertical brand block with text

- **Agent:** ZCode (audit + implementation + local preview)
- **Files:** `src/components/layout/Logo.tsx` only (+29/−24) — plus AI docs
  updates riding in this commit
- **Change:** when `site_identity_info.logoUrl` is set and loads, renders a
  centered vertical brand block (store name with two-tone `.BD` suffix /
  image as brand mark `h-6 md:h-7 max-w-[150px] object-contain` /
  tagline); fallback (empty URL **or** `onError`) stays the byte-identical
  horizontal wordmark; image `alt=""` (decorative — name text adjacent);
  `priority`/`unoptimized` retained
- **Verification:** tsc/lint clean; `npm run build` 39/39 pages;
  **local preview** (dev server, screenshots in
  `scratch/btr0101-preview/`): Case 1 vertical block in header+footer at
  desktop 1440 + mobile 390 (no overflow, actions intact); Case 2 no-logo
  fallback identical to production; Case 3 broken URL → onError
  horizontal wordmark fallback
- **Data impact:** preview wrote `logoUrl` to the shared production DB via
  the admin UI and **restored it to empty** after testing (local +
  production verified clean; production briefly showed the old horizontal
  image layout during the window — self-healed)
- **Local-dev notes:** logout action flaky on localhost (dev cross-origin
  auth quirk; production logout fine) — leftover localhost superadmin
  session in QA browser; IAB needed the `127.0.0.1` origin workaround

### Deployment & production verification (2026-08-21)

- Pushed `238497b..185301b`; deployed in ~2 min (chunk-set detection)
- QA 5/5: (1) logo configured → vertical brand block in header AND footer
  (markup + visual verified); (2) no-logo fallback byte-identical wordmark;
  (3) broken URL → `onError` horizontal wordmark fallback, broken img
  purged; (4) mobile 390 — no overflow, all 4 header actions usable;
  (5) admin logged out after testing
- **Mid-QA event:** the OWNER uploaded a real logo via the Media Library
  during the test window (fresh `bitoron/media` asset), overwriting the
  QA test URL — treated as owner data, preserved untouched; final capture
  confirms the vertical block renders correctly with the owner's logo
- Result: BTR-010.1 **Verified (Production)**

---

## 2026-08-21 — BTR-011 [ZCODE] Back homepage section visibility, order, and headings by database config

- **Agent:** ZCode (audit + implementation, Phase A per GATE 1 approval)
- **New:** `src/lib/homepage/sectionConfigSettings.ts` — canonical
  19-section registry (13 renderable, incl. 6 new ids: featured-products
  rail, feature-strip, statistics, how-it-works, CTA, trust-badges;
  6 unsupported with seed-mirroring defaults), `homepage_section_config`
  SystemSetting get/set with byte-identical defaults, order helpers
- **Storefront:** `page.tsx` + `BelowTheFold.tsx` render by config
  (group-aware order top/rails/below), visibility honored,
  **hidden sections skip their data fetching** (rails/categories fetched
  only when enabled; below-the-fold sections self-fetch only when
  rendered); heading overrides for TopCategories, 4 rails, HowItWorks,
  Testimonials (`title` props added to the latter two)
- **Admin:** `HomepageManager` DB-backed (optimistic toggle/move with
  revert-on-error, server-fetched list, "No frontend renderer yet"
  badges, schedule UI removed); `SectionEditorClient` settings →
  `updateHomepageSectionConfigAction` (role-guarded, audited,
  revalidatePath); featured-categories content path preserved with legacy
  key coherence write; `[sectionId]` notFound() for unknown ids;
  Danger Zone copy updated (DB-backed config not affected by reset)
- **Pre-commit verifications (GATE 2):** (1) fetch-skip confirmed;
  (2) storefront + admin list/editor read ONLY the DB config — zero
  storefront references to `bitoron.admin.v5`, settings state sourced
  from server props; (3) Danger Zone reset = localStorage clear + mock
  re-seed only — DB rows untouched, no mixed state reachable;
  (4) file set contains no forbidden-zone files
- **Verification:** tsc clean · lint clean · build full pass (39/39)
- **Data impact:** new `homepage_section_config` row created lazily on
  first admin save; no migration; no existing key modified; localStorage
  mock data NOT migrated (fresh start)
- **Deferred (Phase B):** cross-group reordering, schedule enforcement,
  renderers for the 6 unsupported sections, Hero/CTA copy overrides
