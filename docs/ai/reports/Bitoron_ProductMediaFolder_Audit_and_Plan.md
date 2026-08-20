# Bitoron — ProductMediaFolder (DAM Layer) Audit & Implementation Plan

**Mode:** READ-ONLY audit + design. No code modified. Awaiting approval before implementation.
**Audited HEAD:** `4275fc2` (includes Stage 3C folders, 3D server-backed Media Library, 3E Gallery Pro).

---

## PART 1 — AUDIT

### 1. Current Prisma schema (relevant models)
- **Product** (`schema.prisma:368-405`): `id` (cuid; seeded products may carry slug-style ids — both immutable), `name`, `slug @unique`, status/pricing/timestamps. No folder-related fields.
- **ProductImage** (`:435-449`): `id`, `productId` (Cascade), `url`, `alt?`, `position Int @default(0)`, `mediaAssetId?` (SetNull), indexes on `[productId]`, `[mediaAssetId]`.
- **MediaAsset** (`:413-433`): `provider`, `providerId` (Cloudinary public_id), `originalUrl`, `publicUrl`, mime/dims/bytes, **`folder String?`** (free string — the only folder notion today), `productImages` relation.
- **Relations:** `Product 1─< ProductImage >─1 MediaAsset`. **No folder or usage model exists** — folders are strings; usage is derived via `productImages` relation at query time (`getAdminMediaAssetsAction` returns `attachedProducts`).
- **Migrations:** none added by 3C/3D/3E (latest: `20260811113725_add_order_contact_email`).

### 2. Current upload flows
| Flow | Path | Folder |
|---|---|---|
| Product-form upload | `ProductImageUploader` → `uploadProductImageAction(formData, productId)` (`mediaActions.ts:76-120`, ADMIN/SUPER_ADMIN, ≤8MB `image/*`) | `bitoron/products/{sanitizedId}` |
| Clipboard paste (Ctrl+V / button) | `handlePaste` (`ProductImageUploader.tsx:120-145`) — keeps only `kind==="file" && type.startsWith("image/")`; text ignored; renamed `pasted_image_…` | same product action/folder |
| Media Library upload | `MediaLibrary.tsx:118-120` — reuses `uploadProductImageAction` when the active folder is `bitoron/products/*`, else `uploadMediaFileAction` (`bitoron/media`) | per active folder |
| New-product drafts | `NewProductClient` pre-allocates a CUID (`generateCuid()`) and `createAdminProductAction` adopts it as the real Product.id (`catalogActions.ts:466`) — uploads land in the eventual product folder | `bitoron/products/{preallocatedId}` |
| Deposit proofs | `uploadDepositProofImageAction` | `bitoron/deposit-proofs` (out of scope) |

### 3. Current Cloudinary folder strategy
- Format today: **`bitoron/products/{rawProductId}`** — no slug/name component anywhere; immutable per product; rename of name/slug changes nothing (`updateAdminProductAction:632-638` touches slug only; zero folder derivation from slug).
- Production distribution (724 assets): flat legacy `bitoron/products` **408** · `bitoron/media` **309** · per-product id folders **3** + 1 legacy slug-id folder (`rgb-sunset-lamp`) · deposit-proofs 1. Only 4 of 160 active products have dedicated folders — the overwhelming majority of existing assets live in the two flat folders.
- Resolution is **URL-based everywhere** (`resolver.ts:21-25`: `mediaAsset.publicUrl → url → fallback`); no consumer reads folder paths. Files never move on rename.

### 4. Migration impact assessment
- **Existing Cloudinary URLs:** untouched by this proposal (no file moves, no `publicUrl` rewrites — Cloudinary URLs embed the folder path, so any move would break them; we don't move).
- **Existing products:** continue to resolve via `ProductImage.url/mediaAsset` regardless of folder — zero render risk.
- **Existing Media Library:** folder tree derives from `distinct MediaAsset.folder` — flat folders remain visible; product folders gain display names via the new join (below).
- **Risks:** (a) backfill must map 160 products to correct folder records without claiming files live where they don't; (b) shared flat folders must not become "one product's" folder; (c) abandoned draft uploads (preallocated id, no product row) have no PMF owner — must display sensibly; (d) new migration = first schema change since Stage 1 — needs your explicit approval.

---

## PART 2 — ProductMediaFolder DESIGN

### Database change (one new model + relation; one migration)
```prisma
model ProductMediaFolder {
  id               String   @id @default(cuid())
  productId        String   @unique          // one folder per product (enforced)
  displayName      String                    // display layer ONLY — follows product name
  cloudinaryFolder String                    // backend identity — IMMUTABLE after creation
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
  product          Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@index([cloudinaryFolder])
}
```
`Product` gains `mediaFolder ProductMediaFolder?`.

### Identity contract (the core safety rule)
- **Backend identity = `productId`** (already in the folder path) — the `cloudinaryFolder` is written once and never changed.
- **Display layer = `displayName`** — updated when the product name changes; affects labels only.
- New-product folder shape: `bitoron/products/{slugify(product-name)}__{product-id}` (human-friendly in the Cloudinary console; the `__id` suffix guarantees uniqueness and permanence).
- Existing per-product folders keep their raw shape (`…/{id}` or the legacy `…/rgb-sunset-lamp`) — PMF simply points at what exists.

### Migration strategy (backfill — DB writes, needs your approval; no file moves)
For each of the 160 products, in one transaction:
1. If the product has MediaAssets in a folder of the form `bitoron/products/{its own id}` (or its legacy slug-style id folder) → `cloudinaryFolder` = that existing folder.
2. Else → `cloudinaryFolder` = `bitoron/products/{slugify(currentName)}__{id}` (a *destination registry* for future uploads — existing assets stay in the flat folders and keep rendering via URLs).
3. `displayName` = current product name.
Shared flat folders (`bitoron/media`, `bitoron/products`) get **no** PMF rows — they render in the library under static labels ("General Uploads", "Legacy Product Uploads").

### New product workflow
`createAdminProductAction`: in the existing tx, after product create → `productMediaFolder.create({ productId, displayName: name, cloudinaryFolder: bitoron/products/${slugify(name)}__${id} })` (works identically for the preallocated-id flow). Upload actions resolve the target folder via PMF first, falling back to composing `bitoron/products/{id}` if a PMF row is somehow absent (defensive).

### Product rename handling
`updateAdminProductAction`: when name changes → `productMediaFolder.update({ where: { productId }, data: { displayName: newName } })` **only**. Never touch `cloudinaryFolder`, never call Cloudinary rename.

### Media Library UX
- `getAdminMediaAssetsAction` folder tree: join folders → PMF (`cloudinaryFolder` match) to emit `{ folder, label: "📁 ${displayName}", productCount/assetCount, productId? }`; flat folders keep static labels.
- Library folder dropdown & breadcrumb show the display name; the raw path remains visible as a mono subtitle (managers can still correlate with Cloudinary).
- Show per-folder: product name, image count, folder status (linked/legacy/unlinked).
- Gallery Pro "Open Product Folder": title becomes the displayName; filter stays `PMF.cloudinaryFolder`.

### Safety requirements (unchanged from Stage 3H posture)
Any destructive op still gated on reference checks (`productImages`, `attachedProducts`); PMF adds no deletion path; deletion of a PMF row only via product cascade.

---

## PART 3 — IMPLEMENTATION PLAN (after approval)
1. **Schema + migration** (`add_product_media_folder`) — table only, zero data changes.
2. **Backfill script** (transactional, DIRECT_URL; 160 upserts; verification counts) — separate explicit approval like Stage 2.
3. **Server wiring:** create/rename flows + upload-action folder resolution via PMF (`mediaActions.ts`, `catalogActions.ts`).
4. **Media Library labeling** (`getAdminMediaAssetsAction` tree + `MediaLibrary.tsx` display) + Gallery Pro shortcut title.
5. **QA (7 tests as specified):** existing images load · existing edit/save safe (re-run zero-write check) · new product creates PMF · upload lands in `{slug}__{id}` folder · rename updates displayName only (folder immutable) · library shows friendly names · zero Cloudinary URL changes.

### Disposition
- **MUST CHANGE:** schema (+1 model/migration), create/rename actions, upload folder resolution, library tree labeling.
- **SHOULD CHANGE:** gallery shortcut title, unlinked-upload grouping label.
- **CAN REMAIN UNCHANGED:** resolver, ProductImage sync (3B planner untouched), Cloudinary provider, all existing files/URLs/folders.
- **DO NOT TOUCH:** existing `cloudinaryFolder` values once written, existing assets' locations, deposit-proof flow, Stage 3B diff-sync.

---

*Housekeeping note from the earlier interrupted QA: one test row (`…oa1r9c`, `/products/t900-ultra-smart-watch-1.svg`, position 4) remains attached to `rgb-sunset-lamp` from the Stage 3B T2 add test — recommend removing it via a normal admin edit whenever convenient (disclosed, harmless).*
