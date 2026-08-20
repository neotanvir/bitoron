# Bitoron — Product Image Gallery Architecture Audit (Stage 3A)

**Mode:** READ-ONLY audit. No code, database, or Cloudinary changes were made.
**Baseline state:** Stage 1 fix deployed (`17af0a0`) · Stage 2 backfill complete (622/622 ProductImages linked) · production edit/save regression PASSED · 279 orphan MediaAssets intentionally untouched.

---

## 1. Current Architecture

```
Product ──< ProductImage >── MediaAsset ──→ Cloudinary
(cuid id)   (url, alt,        (provider=CLOUDINARY,
             position,         providerId=public_id,
             mediaAssetId?)    originalUrl, publicUrl,
                               folder, mime/bytes/dims)
```

| Responsibility | File / function |
|---|---|
| Upload (admin) | `src/app/actions/admin/mediaActions.ts` → `uploadMediaFileAction` (ADMIN/SUPER_ADMIN, `image/*`, ≤8MB, folder `bitoron/media`) |
| Upload (reseller proofs) | `src/app/actions/reseller/depositProofActions.ts` (folder `bitoron/deposit-proofs`) |
| MediaAsset creation | `src/lib/media/service.ts` `uploadMedia()` — provider call + DB row, **folder param is dynamic** (`providers/cloudinary.ts:12`) |
| ProductImage create | `catalogActions.ts` `createAdminProductAction:519-529` (`createMany`, `position: idx`, `mediaAssetId`) |
| ProductImage sync on edit | `updateAdminProductAction:696-710` — **delete-all + recreate** in one tx |
| Detail read (now fixed) | `getAdminProductDetailAction:368-374` returns `mediaAssetId` (Stage 1) |
| Image deletion | **None exists.** `deleteMediaAsset` (`service.ts:40-45`) has zero callers and doesn't remove the DB row |
| Ordering | `position` column only; editor has no reorder UI (insertion order) |
| Media Library UI | `src/components/admin/media/MediaLibrary.tsx` — **localStorage-backed list** (`useMedia()` store), real uploads, fake deletes |
| Storefront render | `ProductGallery.tsx` via `resolver.ts` (`mediaAsset.publicUrl → url → fallback`), ordered by `position asc` |

## 2. Current Cloudinary Flow
- All uploads: server-mediated (`buffer → cloudinary.uploader.upload`), Admin SDK.
- Folder is a **call-site string** → dynamic per-upload folders are already supported (proven by `bitoron/deposit-proofs`). No provider change needed for `bitoron/products/{productId}/`.
- `MediaAsset.providerId` already persists the Cloudinary `public_id` — everything needed for a future safe-delete exists.
- Current folders in production: `bitoron/products` (408), `bitoron/media` (292), `bitoron/deposit-proofs` (1).

## 3. Product-Folder Recommendation
Use **`bitoron/products/{productId}` with the immutable Product.id** (never slug/name — both are editable).
- Product.id is stable for both legacy slug-style ids and cuids; renames never move files.
- **No schema change required** (`MediaAsset.folder` is already a free string).
- New-product flow problem: images are uploaded **before** the product row exists. Two safe options:
  - **(A — recommended)** Create the product first as `DRAFT` in a small pre-step (or on first image add), then upload into its folder. Fits the existing tx (product create precedes `productImage.createMany`).
  - **(B)** Upload drafts to `bitoron/products/drafts/` and **leave them there** after save (folder is organizational only; do NOT move files post-upload — moving violates the no-forced-migration rule and adds failure modes).
- Existing images stay wherever they are (`bitoron/media`, `bitoron/products`) — the resolver is location-agnostic.

## 4. Existing-Product Safety Strategy
- Read path never depends on folder: `getMediaUrl()` resolves via the relation. Old and new assets coexist transparently.
- Never re-point existing `mediaAssetId`s; never "re-file" old assets.
- All new code paths must treat `MediaAsset` rows as **append-only until Safe Deletion (Stage 3H) exists**.

## 5. ProductImage Sync Strategy (replace delete-recreate)
Recommended: **diff-based sync** on `updateAdminProductAction`:
- Match incoming drafts to existing rows by **stable key**. Note: the client must echo a stable identifier — `ProductImage.id` for surviving images (already returned by detail action), temp ids (`up_…`/`med_…`) for new ones.
- Existing kept → `UPDATE` (`position`, `alt`; never touch `mediaAssetId` unless a new asset is intentionally attached).
- New → `CREATE` · Removed → `DELETE` (row only; asset untouched).
- **Benefits:** stable ProductImage ids (no churn), no position renumbering surprises (observed 1-based → 0-based shift), cheaper writes, future per-image references safe.
- **Risks:** more complex matching logic; must handle id spoofing (client could send another product's image id → server must verify `image.id` belongs to `productId` before updating). Mitigate with `updateMany({ where: { id, productId } })` scoping.

## 6. Order / Primary Design
- `position Int @default(0)` + `alt` already exist → **no schema change**.
- Primary = `position 0` (min). First image is already implicitly primary everywhere (`take: 1` lists, gallery index 0).
- Drag/drop: client reorders array → save writes sequential positions (0..n-1) via the diff sync; minimal position writes (only changed tails).
- ID churn avoided by the diff sync; positions are stable after first 0-based save.

## 7. "Insert Image" Experience (design)
`+ Insert Image` opens one popover with four paths, all funneling into the same draft model (`{url, mediaAssetId}`):
1. **Upload** — file input → existing upload action (folder `bitoron/products/{productId}` in edit flow).
2. **Paste Image (Ctrl+V)** — see §8.
3. **Paste Image URL** — see §9.
4. **Media Library** — server-backed picker (Stage 3F) returning `{id, publicUrl}` → draft `{url: publicUrl, mediaAssetId: id}` (reuse without duplication).

## 8. Copy/Paste (clipboard) Design
- Listen to `paste` events on the uploader surface. Inspect `event.clipboardData.items`:
  - `kind === "file" && type.startsWith("image/")` → `getAsFile()` yields a **Blob/File** (screenshots, copies from other sites) → wrap as `File`, run the **same client validations** (type/size) → the **existing upload action** via `FormData`. No new server surface.
  - `kind === "string"` (text/uri-list or plain text) → route to the URL-import path (§9), never auto-upload.
- Distinction is inherent in the clipboard API — image binary vs text never collide.
- Add the uploader as a paste target (focus/`tabIndex`) + a visible "or press Ctrl+V" affordance; guard against double-paste while uploading.

## 9. Paste-Image-URL Import (server-side, design only)
New action `importImageFromUrlAction(url)` — hardening checklist:
- **Scheme allowlist** (`https:` only; `http:` reject or upgrade).
- **Host/IP resolution:** resolve DNS server-side; reject private/loopback/link-local/CGNAT/unique-local ranges (SSRF), both IPv4+IPv6; re-check after redirects.
- **Redirects:** follow max 2, re-validating each hop (SSRF via redirect + DNS rebinding: resolve per hop, pin IP or re-validate).
- **Fetch limits:** hard timeout (e.g. 10s), `Content-Length` pre-check + streamed byte cap (≤8MB), abort on overflow.
- **Content sniffing:** verify magic bytes (not just `Content-Type`) — reject non-image, disallow SVG (XSS vector) unless sanitized; re-encode/normalize via Cloudinary upload (the provider itself parses the image — a strong second gate).
- **Auth/RBAC + audit** same as uploads; store as a normal MediaAsset (folder `bitoron/imports` or product folder) — the pipeline never executes fetched bytes.
- Rate-limit per admin user (resource abuse).

## 10. Server-Backed Media Library (design)
- New read action `getMediaAssetsAction({ search, folder, page })` → `prisma.mediaAsset.findMany` (701 rows today; trivial). Keep Cloudinary folder string as the server-side folder facet (`MediaAsset.folder`).
- **Decouple concepts deliberately:** Cloudinary folder = storage organization (`bitoron/products/{id}`, `bitoron/media`, …); Media-Library "folders" can simply BE the `MediaAsset.folder` values (no separate tree needed initially). The localStorage folder-tree + `useMedia()` store slice are retired from the listing path (upload stays server-real, drops the store mirror).
- Picker modal reuses the same component with selection modes.
- Optional later: `@@index([folder])` if listing grows (needs a migration — not required now).

## 11. Safe Deletion (design; nothing deleted now)
An asset may be Cloudinary-destroyed **only if all** hold:
1. Zero `ProductImage.mediaAssetId` references (indexed FK — cheap check).
2. Not referenced by string-URL columns: `Order.depositProofUrl`, `Category.imageUrl`, `Brand.logoUrl`, `Reseller.storeLogoUrl/storeBannerUrl` (LIKE-based guard, or a future references table). String references are the hidden danger — the deposit-proof and category/brand surfaces reference by URL.
3. Soft-delete grace period (e.g. flag `pendingDeletionAt` — optional column, migration-gated) or an explicit admin confirmation listing every reference found.
- Delete order: DB row + Cloudinary destroy (`providerId` exists) in one workflow with audit log; failure of Cloudinary destroy rolls back the row (or retries via job).

## 12. Orphan Management (future; untouched now)
- Definition: MediaAsset with zero relation-references (279 today) **and** zero string-URL matches.
- Flow: orphan *report* first (read-only, filterable, per-folder), then admin-selected deletion through the §11 pipeline; never auto-sweep; deposit-proof folder excluded by default.

## 13. Schema Requirements
**None required** for Stages 3B–3G. Optional (migration-gated, separate approval): `@@index([folder])` on MediaAsset; `pendingDeletionAt` for grace-period deletion.

## 14. Exact Files
**Modify:** `catalogActions.ts` (diff sync + product-folder uploads), `ProductImageUploader.tsx` (Insert Image popover, paste handler, drag order, primary badge, safe-remove), `EditProductClient.tsx`/`formMapping.ts`/`types.ts` (draft model: stable ids, positions), `mediaActions.ts` (product-folder variant + list action), `MediaLibrary.tsx` + `MediaLibraryModal.tsx` (server-backed), `lib/admin/store/*` (retire media slice from listing), `media/service.ts` (delete w/ row removal).
**New:** `importImageFromUrlAction` (URL import), `getMediaAssetsAction`, optionally `deleteMediaAssetAction`.
**Reuse as-is:** `lib/media` provider layer, resolver, `ProductGallery.tsx`, `uploadDepositProofImageAction` pattern.

## 15. Recommended Sequence (adjusted for safety)
1. **3B — Diff-based ProductImage sync** (stable ids; prerequisite for ordering/primary).
2. **3C — Product-folder uploads** (edit flow: `bitoron/products/{id}`; new-product flow: draft-first (option A) or `drafts/` folder).
3. **3D — Insert Image + Ctrl+V paste** (client-only on top of existing upload).
4. **3F — Server-backed Media Library** (reuse becomes real; picker for categories/brands follows cheaply).
5. **3G — Drag ordering + primary** (needs 3B).
6. **3E — URL import** (highest security surface; ship after the boring paths are solid).
7. **3H — Safe deletion** (needs reference checks incl. string URLs).
8. **3I — Orphan management** (report → curated cleanup).

---

## Disposition Quadrants

**MUST CHANGE**
- ProductImage save: delete-recreate → diff sync (id churn + position renumber).
- Media Library listing: localStorage → server-backed `getMediaAssetsAction`.
- Product uploads: fixed `bitoron/media` → `bitoron/products/{productId}` (edit flow).

**SHOULD CHANGE**
- Insert Image popover + clipboard paste (Ctrl+V).
- Drag/drop ordering + explicit primary indicator.
- Uploader UX parity for category/brand images (upload/pick, not URL text fields).
- Delete button honesty: hide/disable until real deletion exists.

**CAN REMAIN UNCHANGED**
- `ProductGallery.tsx` storefront rendering; `resolver.ts`; media provider layer; `MediaAsset`/`ProductImage` schema; deposit-proof flow; existing Cloudinary file locations; orphan assets.

**DO NOT TOUCH**
- Existing `mediaAssetId` values; existing Cloudinary files/folders; `deleteMediaAsset` semantics until 3H; string-URL consumers (`Order.depositProofUrl`, `Category.imageUrl`, `Brand.logoUrl`, reseller store URLs); Prisma schema/migrations (unless the optional index/grace column is separately approved); the 279 orphans.

---

*Audit complete — read-only. No implementation until explicitly approved.*
