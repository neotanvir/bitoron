# Bitoron — Stage 3B ProductImage Diff-Based Synchronization — Implementation Report

**Status:** Implemented and verified. NOT committed/pushed/deployed.
**Safety constraints honored:** no schema/migration changes, no Cloudinary changes, no MediaAsset/Cloudinary deletions, no Media Library / clipboard / URL-import / folder work (Stages 3C+ untouched).

---

## 1. Files Changed

| File | Change |
|---|---|
| **NEW** `src/lib/admin/products/imageSync.ts` | Pure planner `computeImageSyncPlan(existing, incoming)` → minimal create/update/delete operations + `unmatchedIds` for foreign-id rejection + change summary |
| `src/app/actions/admin/catalogActions.ts` | `AdminProductImageInput` gains `id?`/`name?`; `updateAdminProductAction` image block replaced: delete-recreate → **diff sync** with per-row change detection, productId-scoped update/delete, foreign-id DB check that throws; create path now persists `alt` from `name`; detail action returns truthful `alt` (`name: img.alt ?? ""` — cosmetic `"Product image"` fallback removed to prevent placeholder smear into the alt column) |
| `src/components/admin/products/EditProductClient.tsx` | Both save paths (Save + Save Draft) now send `id`, `name` with each image (they previously stripped them — root cause of the first e2e failure) |
| `src/components/admin/products/NewProductClient.tsx` | Both create paths send `name` (feeds the new `alt` persistence) |
| `src/components/admin/products/ProductImageUploader.tsx` | Label fallbacks for the now-truthful empty names (`"Product image"` moved to display-only) |

## 2. Previous Behavior
Every product save deleted **all** ProductImage rows for the product and recreated them: churned row ids on every save, rewrote all rows even with zero changes, renumbered positions, and (pre-Stage-1) severed `mediaAssetId`. Alt was silently dropped (recreated rows always had `alt: null`).

## 3. New Behavior
- Kept image → **UPDATE in place, only if something actually changed** (url, alt, position, mediaAssetId diffed row-by-row). A no-change save performs **zero image writes**.
- New image → CREATE (with `alt` from name, `mediaAssetId`, `position: idx` — the established 0-based convention preserved).
- Admin-removed image → row DELETE (MediaAsset and Cloudinary file untouched, per stage rules).
- Incoming ids that match none of the product's rows are checked against the DB: if one **exists**, it belongs to another product → the whole save is **rejected with an explicit error**; if it doesn't exist (client temp ids like `img_…`/`med_…`), it's a creation.
- All update/delete statements are **scoped `{ id, productId }`** — a client-forged id can never write through to another product's row even without the pre-check.

## 4. Data-Safety Analysis
- Pre-implementation inspection confirmed: `updateAdminProductAction` was the **only** writer of ProductImage rows besides the create path; **nothing anywhere references ProductImage.id** (order/cart/review surfaces snapshot URLs/strings), so deletes remain safe and id preservation has no external-contract risk.
- mediaAssetId can only change when the incoming payload explicitly carries a different value; it is never implicitly nulled (null arrives only if the client sends null).
- Entire sync runs inside the action's existing `prisma.$transaction` — any failure (foreign id, vanished row, FK error) rolls back everything.

## 5. ProductImage ID Preservation Proof
End-to-end on the shared DB (localhost dev, product `rgb-sunset-lamp`):
- Save #2 (fixed client) executed the full action — proven by `PRODUCT_UPDATED` audit entry (2026-08-18T12:02:12Z) and bumped `product.updatedAt`.
- Before/after row snapshots are **byte-identical** — same 4 ids (`…3knjtf`, `…9b2bc8`, `…3qo8vg`, `…18u8bz`), same urls, alts, positions, asset links. **Zero image writes.**
- (Save #1, before the client fix, reproduced the old churn signature — ids replaced, assets preserved — which is how the payload-stripping bug was caught.)

## 6. mediaAssetId Preservation Proof
- Both e2e saves kept all four `mediaAssetId` values identical (verified byte-for-byte).
- Planner test G proves asset re-point/nulling only occurs when explicitly submitted; test F proves legacy null-asset rows stay null when untouched.

## 7. Test Results
**Planner logic tests (pure function, A–H + extras) — all passed:**
A no-change → 0 ops · B add → exactly 1 create (+unmatched temp id surfaced) · C middle-removal → 1 delete + exactly 1 position-shift update · C2 tail-removal → pure delete, 0 updates · D reorder → only shifted rows' positions · E metadata → single-field update · F legacy null-asset preserved · G intentional asset change/null expressible, never accidental · H foreign id flagged for rejection and never written through · empty incoming → all deletes.
**Tooling:** `git diff --check` clean · `npm run lint` clean · `npx tsc --noEmit` exit 0 · `npm run build` 39/39 (run twice, including after the client fix).
**End-to-end:** zero-write no-change save proven (see §5).

## 8. Remaining Stage 3 Work (unchanged scope)
3C product-specific folders → 3D Insert Image/clipboard → 3F server-backed Media Library → 3G drag ordering + primary UI → 3E URL import → 3H safe deletion → 3I orphan management.

## 9. Risks Discovered
1. **Client payload stripping was the hidden second half of the bug** — even with the server-side Stage-1 fix, the edit client discarded `id`/`name`; any server-side diffing would have silently degraded to full replacement. Fixed in this stage; future client changes must keep sending `id`.
2. The truthful-alt round-trip changes the editor's image label from "Product image" to blank for unlabeled images (display-only fallback added client-side).
3. Save #1 during testing replaced this test product's row ids once more (assets intact) — expected consequence of testing mid-fix on the shared DB; final state is stable and linked.
4. The no-change save no longer touches image rows at all, so per-image audit trails of "no-op" saves disappear (they were noise, not signal).
