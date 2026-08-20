# Bitoron.bd — Live Visual QA / UI Audit Report

> **⚠️ VERIFICATION ADDENDUM (2026-08-21):** Two findings below were later
> disproven by code-level audit and are RETRACTED:
> 1. The "stale build / 114 commits behind" meta-finding — `/api/version`
>    **hardcodes** its version/commit strings (`src/app/api/version/route.ts`)
>    and does not reflect the deployed build. Production was running
>    main-equivalent code (BTR-012 will fix the endpoint).
> 2. VQA-001 "empty testimonials section" — the live site renders the 3
>    default testimonial cards; the "empty" appearance was a clip-boundary
>    artifact plus a transient hydration-era issue, and the quoted heading
>    string never existed in the codebase. On current `main` the section
>    returns `null` when empty, so heading-only rendering is impossible.
> All other findings stand. See `docs/ai/CHANGELOG_AI.md` and the BTR-008/009
> audit trail for details.

**Date:** 2026-08-20
**Target:** https://bitoron.bd (production)
**Mode:** READ-ONLY visual QA — no saves, no CMS changes, no orders/withdrawals, no code/DB changes, no commits/deploys
**Viewports:** Desktop 1440×900 · Mobile 390×844, 375×812
**Evidence:** 35 screenshots in `scratch/visual-qa-2026-08-20/` (referenced as `NN_*.png` below)
**Sessions inspected:** Anonymous storefront · Demo reseller (reseller@bitoron.bd, pre-existing in QA browser) · Super Admin (read-only)

---

## ⚠️ Meta-Finding First: Production Is Running a Stale Build

`GET /api/version` reports:

```json
{"version":"v0.3.0","commit":"6f784a8","environment":"production","status":"online"}
```

- `6f784a8` ("feat: Reseller Business Engine Phase 2 and Homepage Optimization Phase 3") is an **ancestor** of the verified baseline `7fd5004` — **114 commits behind `main`**.
- Consequence: the "known deployed fixes" in the brief (7fd5004 settings cleanup, 4253353 hydration fix, 8486da2 CMS↔storefront wiring, 5b346a0, 4f24d3d, BTR-001/002/006 refinements) are **not all in the running build**.
- Hard evidence: the Homepage CMS in admin contains 1 testimonial ("Tanvir Ahmed / Top Reseller Partner"), yet the storefront renders the testimonials section **heading only, with zero cards and a different heading** ("What Our Customers Say" vs the CMS-configured "What Resellers Say"). The CMS→storefront wiring shipped in 8486da2 is not deployed.
- The footer even prints the raw version string: `© 2026 Bitoron.bd. All rights reserved.v0.3.0` (see VQA-006).

**Several findings below are symptoms of this stale deployment and will change after redeploying `main`.**

---

## 🔴 Critical Visual Issues

### VQA-001 — Empty "What Our Customers Say" section on homepage
- **Page/URL:** https://bitoron.bd/ (≈y 5,400–6,150 at 1440px; evidence `11_home_1440_clip_5400_6150.png`)
- **Section:** Testimonials (below Statistics banner, above CTA banner)
- **Severity:** Critical
- **Problem:** Section heading renders with **no content beneath it** — roughly 400px of blank space between the heading and the CTA banner. Looks broken/unfinished to shoppers.
- **Expected:** Testimonial cards (the CMS has 1 configured: Tanvir Ahmed, Top Reseller Partner, 5★, Verified) or the section hidden.
- **Current:** Heading + empty gap.
- **Fix:** Deploy current `main` (CMS wiring) and/or populate/hide the section in `/admin/homepage/sec_testimonials`.

### VQA-002 — Placeholder helpline number in announcement bar
- **Page/URL:** All storefront pages; evidence `01_home_1440_top.png`
- **Section:** Announcement bar
- **Severity:** Critical (trust)
- **Problem:** Displays `Helpline: 01894-XXXXXXX` with a live `tel:01894XXXXXXX` link. Placeholder digits shown to customers on production.
- **Fix:** Known code issue — replace with the real support number (+880 1614400209 already shown in footer/contact page).

### VQA-003 — "Demo checkout" disclaimer on production checkout
- **Page/URL:** https://bitoron.bd/checkout; evidence `35_checkout_1440.png`
- **Section:** Payment Method
- **Severity:** Critical (trust/conversion)
- **Problem:** Paragraph reads "**This is a demo checkout — no real payment is processed.**" on the live store. Undermines confidence at the most sensitive step.
- **Expected:** No "demo" language; COD is a real payment method.
- **Fix:** Remove/replace the copy for production.

---

## 🟠 High Priority UX Issues

### VQA-004 — Feature Strip: orphan 5th card + text truncation on mobile
- **Page/URL:** Homepage Feature Strip at 390px (`13_home_390_featurestrip.png`) and 375px (`16_home_375_featurestrip.png`)
- **Severity:** High (mobile)
- **Problem:** 5 cards ("No Investment / High Profit / Fast Delivery / Trusted Platform / 24/7 Support") lay out 2+2+**1** — the "24/7 Support" card sits alone, left-aligned, in the last row. At 375px the sub-text **truncates with ellipsis** ("No need to…" instead of "No need to buy stock") — cards use `truncate`.
- **Expected:** Balanced grid (e.g., last row spans 2 columns) and full text visible or wrapped.
- **Desktop:** OK — all 5 cards in one row, no truncation (`08_home_1440_clip_4300.png`).

### VQA-005 — Admin Settings contact fields render empty on first load (race), populate only after refetch
- **Page/URL:** /admin/settings; evidence first visit vs revisit (structure dumps)
- **Severity:** High
- **Problem:** On first navigation after login, Support Phone / WhatsApp / Email / Office Address render **empty** (with required asterisks) although values exist; on a later visit the same fields show +880 1614400209 etc. No loading state distinguishes "loading" from "empty".
- **Risk:** Combined with the known Store Identity persistence bug, an admin saving during the empty-render window can wipe contact details.
- **Fix:** Skeleton/disable save until contact fetch resolves.

### VQA-006 — Footer copyright leaks raw build version
- **Page/URL:** All pages; evidence `19_reseller_payout_modal.png` (footer visible)
- **Severity:** High (polish, easy fix)
- **Problem:** `© 2026 Bitoron.bd. All rights reserved.v0.3.0` — version concatenated without separator/formatting.
- **Fix:** Strip or format the version segment.

### VQA-007 — Homepage CMS visibility switches: labels contradict state
- **Page/URL:** /admin/homepage; evidence switch dump
- **Severity:** High (admin UX + accessibility)
- **Problem:** Rows show switches labeled "**Hide X** [checked]" for all 10 **visible** sections (inverted semantics), while 3 sections use "**Show X**" unchecked for hidden ones. "10 of 13 visible" confirms the inversion. Screen readers announce "Hide Hero, on" for a visible section; the mixed Hide/Show vocabulary is inconsistent.
- **Fix:** Standardize on one positive label ("Visible on homepage", as the section editor pages already use) across the list.

### VQA-008 — Admin nav/page title mismatches
- **Page/URL:** /admin/customers, /admin/withdrawals
- **Severity:** Medium-High
- **Problem:** Sidebar says "Customers" but page H1 is "**Users**"; sidebar "Withdrawals" → H1 "**Withdrawal Requests**". Inconsistent wayfinding.
- **Fix:** Align H1s with nav labels.

---

## 🟡 Medium Priority UI Issues

### VQA-009 — Feature Strip desktop vertical rhythm slightly tight
- **Page/URL:** Homepage at 1440px (`08_home_1440_clip_4300.png`)
- **Problem:** Gap above strip (vs How It Works) ≈40–50px, below (vs Statistics) ≈30–40px, while product rails use ~48px rhythm. Comfortable-ish but tighter than surrounding sections; the section uses margins (`my-10 sm:my-14`) vs rails' `py-12`.
- **Fix:** Unify with the section spacing scale (e.g., `py-12`+). Verify after redeploy since section order changed in `main`.

### VQA-010 — Payout modal default amount exceeds available balance
- **Page/URL:** /reseller → "Request Payout" modal (`19_reseller_payout_modal.png`)
- **Problem:** "Available for payout: ৳ 70" but Amount field defaults to **1000**. Confusing start state.
- **Fix:** Default to available balance (or empty).

### VQA-011 — Settings identity card lacks its own save control
- **Page/URL:** /admin/settings — "Store Identity & Contact Information"
- **Problem:** Card contains Store name, Tagline, Logo URL **plus** contact fields, but the only button is "**Save Contact Details**" — no explicit identity save; unclear whether identity edits are included. (Field grouping/labels/divider themselves are logical and clean.)

### VQA-012 — Checkout shows a single delivery option at load
- **Page/URL:** /checkout — Delivery Method
- **Problem:** Only "Outside Dhaka · ৳130 · 3–5 days" radio visible before district selection; Inside-Dhaka options absent. City selector disabled until district chosen (correct), but delivery pricing appearing incomplete at load is confusing.

### VQA-013 — Media Library polish
- **Page/URL:** /admin/media (`33_admin_media_1440.png`)
- **Problem:** Folder dropdown uses emoji-prefixed names ("📁 Adjustable Dumbbell Set (20kg) (0)"); some folders show count 0 / empty thumbnail slots.

### VQA-014 — Testimonials editor polish
- **Page/URL:** /admin/homepage/sec_testimonials (`26_admin_cms_testimonials_1440.png`)
- **Problem:** Rating selector is a dropdown of star-emoji strings ("⭐⭐⭐⭐⭐ (5 Stars)") — functional but unpolished; no avatar preview thumbnail. Same missing-preview pattern in Promo Banners editor (`25_admin_cms_promobanners_1440.png`).

### VQA-015 — Authenticated users bounced to homepage (not dashboard)
- **Page/URL:** /login, /register while signed in
- **Problem:** Both redirect authenticated users to `/` rather than their role dashboard; also makes these pages uninspectable while logged in. Minor, but dashboard is the friendlier target.

### VQA-016 — Blog is empty while promoted in main nav
- **Page/URL:** /blog
- **Problem:** "No articles yet" (proper empty state with CTA — good), but primary nav + footer market an empty section.

### VQA-017 — Cart persists across logout
- **Page/URL:** /cart (localStorage-backed)
- **Problem:** Cart (5 items) survived logout/login cycles. Acceptable pattern, but worth a conscious decision for shared devices.

---

## 🟢 Low Priority Polish

- **VQA-018 — English button is inert** (click yields focus only, no menu/tooltip). *Future i18n placeholder — intentionally retained; not a removal task.*
- **VQA-019 — Announcement bar on mobile:** helpline + English hidden (`hidden sm:flex`) — only the scrolling promo text shows. Intentional responsive choice; fine.
- **VQA-020 — Undefined ink color tokens** (`text-ink-700/500/300` used in AnnouncementBar, FeatureStrip subtitle, Settings helpers are not defined in the deployed theme) — affected text silently inherits color. Verify contrast after redeploy.
- **VQA-021 — Wishlist "(0 items)" vs cart "5" badge phrasing** — minor inconsistency in header count labels (link text vs badge).
- **VQA-022 — Product card titles truncate to 2 lines** on /products grid (consistent truncation, acceptable; noted for awareness).
- **VQA-023 — 404 page**: renders branded "Product Not Found" page with title — works, no visual defects.
- **VQA-024 — Reseller wallet: 6 dense cards** whose relationships (Available 70 / Pending 205 / Total 140 / Withdrawn 100) aren't visually obvious; explanatory subtexts exist, but a grouped layout (available vs lifetime) would read better.

---

## 📱 Mobile Issues (390 / 375)

| ID | Finding | Evidence |
|---|---|---|
| VQA-004 | Feature Strip orphan card (2+2+1); text ellipsis at 375 | `13_`, `16_` |
| — | **No horizontal overflow** on homepage, product detail, or reseller dashboard at 375/390 (scrollWidth ≤ viewport) | checks inline |
| — | Header icon row slightly tight but nothing clipped; hero headline and CTAs legible; CTA button ~30–36px tall (slightly small for a primary CTA) | `12_home_390_top.png` |
| — | Product rails: 2-col grid, adequate gutters, touch targets ≥44px | `14_home_390_rails.png` |
| — | Reseller dashboard: wallet cards stack 1-per-row, action buttons full-ish width, no overflow | `20_reseller_390_top.png` |

## 🖥️ Desktop Issues (1440)

All VQA-001/002/009 above; otherwise the 1440 layout is clean: balanced product detail 40/60 columns, consistent admin tables/cards, no overflow (scrollWidth 1425 ≤ 1440). 1280 was superseded by the kernel/browser incident; no blocking issue pattern suggests 1280-specific risk, but it was not formally captured — recommend including in the post-deploy re-check.

## ⚙️ Admin UI Issues
VQA-005, VQA-006, VQA-007, VQA-008, VQA-011, VQA-013, VQA-014. Sidebar contains all 10 briefed pages (plus Brands, Coupons, Courier, Notifications, Reports, Reviews, Users, Wallets, Roles, Audit Log — out of scope per brief).

## 🏠 Homepage Issues
VQA-001, VQA-004, VQA-009, VQA-020. Hero carousel (3 slides + dots/arrows), Top Categories (11 links + More), Trending/New Arrival/Featured/Best Selling rails (10 cards each), How It Works (3 steps), Statistics (3 dark-navy stats), CTA banner, TrustBadges all render correctly with images, ratings, badges and CTAs.

## 🛒 Customer Experience Issues
VQA-002, VQA-003, VQA-012, VQA-015, VQA-017. Otherwise: login/register forms well structured (labels, show-password, social buttons, links); cart page complete (profit display, summary, recommendations with Low Stock badge); checkout hierarchy logical (Contact → Address → Delivery → Payment, separators, disabled "coming soon" payment radios clearly badged).

## 👤 Reseller Experience Issues
VQA-010, VQA-024. Otherwise solid: welcome + Reseller Code, 6 wallet cards with helper text, Panel-Based workflow explainer, orders table (10 cols incl. Deposit Proof/Thread, "Submit proof" actions), withdrawal history with **structured payment details verified** — `BKASH (01700000003)`, `NAGAD (01800000003)`, `ROCKET (01711000003)`, `BANK_TRANSFER (123456789)` with Pending/Cancel, Rejected, Paid states (BTR-004 ✓). Payout modal: method-aware fields (bKash wallet: Mobile Number + Account Type Personal/Agent).

## 🔗 Broken/Dead Links
**None found.** Checked and resolved with correct titles/H1s: /about, /privacy, /terms, /blog, /contact, /pricing, /become-a-reseller, /categories, /wishlist, /products/*, /reseller, /admin/* (as superadmin), footer social links (facebook.com/bitoron.bd, instagram.com/bitoron.bd, youtube.com/@bitoron), tel:/mailto:/wa.me links well-formed.

## 📝 Placeholder / Mock Content
- VQA-002 helpline `01894-XXXXXXX`
- VQA-003 "demo checkout" copy
- VQA-006 version string in copyright
- Testimonials section: configured CMS testimonial not shown (stale deploy) — homepage shows none
- Promo banners use SVG paths (`/banners/electronics-sale.svg`) — rendered correctly
- Statistics values (10,000+ Resellers / 5,000+ Products / 50+ Categories) vs actual catalog (47 products) — marketing claims, flag for content review

---

## 🏆 TOP 10 VISUAL/UX FIXES (ranked)

1. **Deploy current `main`** — production is 114 commits behind (v0.3.0/6f784a8); root cause of VQA-001 and several others.
2. **Fix the empty "What Our Customers Say" homepage section** — populate via CMS (post-deploy) or hide the section today.
3. **Remove "demo checkout" language + replace placeholder helpline** on production (VQA-003, VQA-002).
4. **Feature Strip mobile layout** — fix orphan 5th card and 375px text truncation (VQA-004).
5. **Admin Settings load-race + save clarity** — loading state for contact fields; explicit identity save control (VQA-005, VQA-011).
6. **Footer copyright version string** cleanup (VQA-006).
7. **CMS switch labels** — single "Visible" semantic, fix inverted Hide/Show naming (VQA-007).
8. **Admin H1/nav consistency** — Customers vs Users, Withdrawals vs Withdrawal Requests (VQA-008).
9. **Checkout completeness at load** — show all delivery options (or explain district-dependent pricing) + add trust indicators (badges, secure-checkout messaging) (VQA-012 + analyzer note).
10. **Payout modal default amount** — clamp to available balance (VQA-010).

---

## ✅ SAFE FOR PRODUCTION (inspected, no changes needed)

- **Homepage:** hero carousel (3 slides, arrows/dots, CTAs), Top Categories grid, 4 product rails (10 cards each), How It Works steps, Statistics banner, CTA banner — all render correctly at 1440/390 with proper images, badges, ratings
- **Feature Strip at desktop 1440** — 5 cards, one row, aligned, no truncation
- **/products** — filters sidebar (categories/price/rating), sort, 5-col grid, consistent cards, discount badges, pagination
- **Product detail** — gallery + thumbnails + fullscreen, variant swatches (Color/Size), price typography (current/strike/save badge), In Stock, quantity stepper, delivery fees, reseller selling-price panel with live profit, share buttons, Description tabs
- **/login & /register** — clean centered cards, labels, show-password, remember-me, social buttons, cross-links
- **/cart** — item rows, profit display, order summary, recommendations, empty-state-free
- **/checkout structure** — logical section hierarchy, separators, disabled future payment methods clearly badged, coupon field, order summary
- **Reseller dashboard** — wallet cards with helper copy, orders table, withdrawal history with structured payment details (BTR-004 verified live), payout modal (method-aware fields), mobile stacking
- **Admin:** dashboard (sidebar, stat cards, chart, recent orders/notifications/low-stock/customers), products/categories/orders/customers/resellers/withdrawals tables (consistent styling, status badges, actions), homepage CMS section list + promo/testimonial editors (structurally sound)
- **Footer** — 3-column layout + social icons, all internal/external links live, contact info real
- **Legal pages** — real, dated content (Privacy, Terms, both "Last updated: 20 July 2026")
- **Responsive integrity** — zero horizontal overflow detected at 375/390 on every tested page
- **English button** — *future i18n placeholder, intentionally retained* (currently inert; no removal recommended)

---

*Audit performed read-only. No settings saved, no CMS changes, no orders/withdrawals created, no approvals, no commits/deploys. The pre-existing cart contents and demo reseller session in the QA browser were left untouched (session switched only to perform the approved admin/reseller inspections).*
