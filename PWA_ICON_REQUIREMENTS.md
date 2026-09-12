# PWA_ICON_REQUIREMENTS.md — Icon Blocker (PWA Phase 2A)

**Date:** 2026-09-12 · **Status:** BLOCKED — awaiting a brand asset decision.

Phase 2A shipped the Web App Manifest **without an `icons` array**. This note records why,
and exactly what is needed to unblock Phase 2B.

---

## Why no icons were added

The instruction was explicit: do not invent a logo, upscale a tiny favicon, add placeholder
icons, or use arbitrary Next.js template icons. Every candidate in the repository fails:

| Candidate | Verdict |
|---|---|
| `src/app/favicon.ico` | **Unusable — it is the Next.js scaffold icon.** Added by commit `f18f9fd` ("Scaffold Next.js 15 project…"), never modified since, and exactly 25,931 bytes — the Next.js template default. It ships alongside the equally untouched `public/next.svg` and `public/vercel.svg`. Its 256×256 entry would technically satisfy the 192×192 installability minimum, but the image is the **Vercel mark, not Bitoron's**. Using it would place another company's logo on users' home screens. |
| `public/*.svg` | `file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg` — all Next.js scaffold leftovers. Not Bitoron branding. |
| `public/banners/*.jpg` | Wide marketing banners, not square marks. |
| `public/categories/*.svg` | Category pictograms, not the app identity. |
| Site logo (`siteIdentity.logoUrl`) | DB-configured, Cloudinary-backed, admin-editable at any time, and not guaranteed square. Unsuitable as a build-time asset: the icon would silently change or 404 if an admin edits it. |
| `Logo.tsx` fallback | Renders an orange `#FD8C23` rounded tile with a white "B" plus wordmark. **Could** be rasterised, but that is a brand decision to make deliberately, not an engineering assumption. |

**Conclusion: no asset in the repository can honestly represent Bitoron as an app icon.**

## Consequence, stated plainly

Without icons the manifest is still **valid and parseable**, and `theme_color` /
`background_color` / `display` all take effect. But browsers will report the app as
**not yet installable** — Chrome's install criteria require at least one icon ≥192×192.

This is the accurate state of the project's branding assets, not a defect introduced by
Phase 2A.

### Related finding worth acting on independently

Because `favicon.ico` is the untouched Next.js scaffold file, **production currently shows
the Vercel triangle as Bitoron's browser-tab favicon**. That is a live branding issue that
predates this work and is not caused by it. The same master asset that unblocks PWA icons
would fix it.

## What is required to unblock

**One square master asset: ≥1024×1024 PNG (transparent background) or, preferably, SVG,
of the approved Bitoron mark.**

From that master, Phase 2B generates:

| File | Size | `purpose` | Notes |
|---|---|---|---|
| `public/icons/icon-192.png` | 192×192 | `any` | Android baseline; installability minimum |
| `public/icons/icon-512.png` | 512×512 | `any` | Splash screen / high-DPI |
| `public/icons/icon-192-maskable.png` | 192×192 | `maskable` | Mark inside the central 80% safe zone |
| `public/icons/icon-512-maskable.png` | 512×512 | `maskable` | Same safe zone |
| `public/icons/apple-touch-icon.png` | 180×180 | — | iOS home screen; **no transparency** — flatten onto `#ffffff` or `#FD8C23` |
| `src/app/favicon.ico` (replace) | 16/32/48 | — | Fixes the Vercel-mark favicon noted above |

**Maskable note:** Android crops adaptive icons to a circle/squircle. The mark must sit within
the central 80% (≈20% padding on all sides), or it will be clipped. A maskable variant is not
the same file as the standard one.

## Decision needed

1. **Preferred:** supply the approved Bitoron mark as a ≥1024×1024 master.
2. **Fallback:** authorise rasterising the existing `Logo.tsx` treatment (orange `#FD8C23`
   tile, white "B"). Visually consistent with the site today, but it should be an explicit
   brand sign-off rather than an engineering default.

Phase 2B is blocked until one of these is chosen. No placeholder icons were created.
