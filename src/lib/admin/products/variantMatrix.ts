// Imported from the module rather than the `@/lib/admin/store` barrel on
// purpose: the barrel re-exports the service layer, which pulls in
// `server-only` and would make this pure module unusable from a unit test.
import { createId } from "@/lib/admin/store/ids";
import type { ProductAttribute, ProductVariant } from "@/lib/admin/store/types";

/**
 * Pure variant-matrix logic for the admin product form. Kept out of
 * `ProductForm.tsx` so the Cartesian/merge rules can be unit tested without
 * rendering the form.
 */

/** Default on-hand units given to a newly generated combination. */
export const NEW_VARIANT_DEFAULT_STOCK = 10;

/**
 * Canonical, order-independent identity for an attribute combination.
 *
 * Attribute names are sorted and both names and values are trimmed and
 * lowercased, so the same combination yields the same key regardless of:
 *   - the order the admin added the attributes,
 *   - PostgreSQL `jsonb` key normalisation (it reorders keys by length then
 *     bytewise, so `{Color,Size}` comes back as `{Size,Color}` after a save
 *     and reload — see `ProductVariant.attributes` in schema.prisma),
 *   - incidental case/whitespace differences while typing.
 *
 * `{ Color: "Red", Size: "S" }` and `{ Size: " s ", Color: "RED" }` both key
 * to `color=red|size=s`.
 */
export function combinationKey(attributes: Record<string, string>): string {
  return Object.keys(attributes)
    .map((name) => ({ name, value: attributes[name] }))
    .map(({ name, value }) => ({
      name: name.trim().toLowerCase(),
      value: String(value ?? "").trim().toLowerCase(),
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map(({ name, value }) => `${name}=${value}`)
    .join("|");
}

/** Cartesian product of the cleaned attribute options, in declaration order. */
function buildCombinations(attributes: ProductAttribute[]): Record<string, string>[] {
  // Options are cleaned (trimmed, deduped, blanks dropped) here rather than
  // while typing — see updateAttributeOptions for why.
  const cleaned = attributes.map((a) => ({
    ...a,
    options: Array.from(new Set(a.options.map((o) => o.trim()).filter(Boolean))),
  }));
  const active = cleaned.filter((a) => a.name.trim() && a.options.length > 0);
  if (active.length === 0) return [];

  let combinations: Record<string, string>[] = [{}];
  for (const attr of active) {
    const temp: Record<string, string>[] = [];
    for (const combo of combinations) {
      for (const option of attr.options) {
        temp.push({ ...combo, [attr.name.trim()]: option });
      }
    }
    combinations = temp;
  }
  return combinations;
}

/** The defaults a genuinely new combination starts with. */
function newVariantFor(
  combo: Record<string, string>,
  basePrice: number,
  baseSku: string,
): ProductVariant {
  const name = Object.values(combo).join(" / ");
  const skuSuffix = Object.values(combo)
    .map((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3))
    .join("-");
  return {
    id: createId("var"),
    name,
    sku: baseSku ? `${baseSku}-${skuSuffix}` : `SKU-${skuSuffix}`,
    price: basePrice || 0,
    compareAtPrice: null,
    cost: 0,
    stock: NEW_VARIANT_DEFAULT_STOCK,
    attributes: combo,
  };
}

/**
 * Normalises the default flag so at most one variant carries it.
 *
 * Single-default is enforced here and again server-side before persisting,
 * rather than by a DB constraint: PostgreSQL would need a partial unique index
 * (`... WHERE "isDefault"`), which Prisma cannot express in the datamodel and
 * which would therefore surface as permanent schema drift.
 *
 * The first flagged variant in array order wins; the rest are cleared. A
 * variant list with no flag is returned unchanged (no default is valid).
 */
export function normalizeDefaultVariant(variants: ProductVariant[]): ProductVariant[] {
  let seen = false;
  return variants.map((variant) => {
    if (!variant.isDefault) return variant.isDefault === undefined ? variant : { ...variant, isDefault: false };
    if (seen) return { ...variant, isDefault: false };
    seen = true;
    return variant;
  });
}

/**
 * Builds the variant matrix for the current attributes, preserving admin edits
 * on every combination that survives.
 *
 * Regeneration used to replace `values.variants` wholesale, so re-generating
 * after adding or removing a single option reset the SKU, price and stock of
 * every other row. Combinations are now matched by `combinationKey`, not by
 * array position or the previously index-and-timestamp-based variant id.
 *
 * - Surviving combination → keeps its id, sku, price, compareAtPrice, cost,
 *   resellerPrice, stock, image (imageUrl + mediaAssetId) and default flag;
 *   adopts the freshly generated `name`/`attributes` so a case or whitespace
 *   correction still reaches the label.
 * - New combination → generated SKU, base price, default stock, no image, not
 *   default.
 * - Combination no longer produced → omitted. If the removed combination held
 *   the default flag, the product is simply left with no default rather than
 *   the flag jumping to an unrelated row.
 */
export function generateVariantsFromAttributes(
  attributes: ProductAttribute[],
  basePrice: number,
  baseSku: string,
  existingVariants: ProductVariant[] = [],
): ProductVariant[] {
  const previous = new Map<string, ProductVariant>();
  for (const variant of existingVariants) {
    const key = combinationKey(variant.attributes ?? {});
    // First writer wins: if two rows somehow share a key, keep the earlier one
    // rather than letting a later duplicate overwrite the admin's edits.
    if (!previous.has(key)) previous.set(key, variant);
  }

  const merged = buildCombinations(attributes).map((combo) => {
    const generated = newVariantFor(combo, basePrice, baseSku);
    const kept = previous.get(combinationKey(combo));
    if (!kept) return generated;

    return {
      ...generated,
      id: kept.id,
      sku: kept.sku,
      price: kept.price,
      // compareAtPrice, cost and resellerPrice are optional on ProductVariant,
      // and compareAtPrice/resellerPrice are legitimately null when the admin
      // cleared them — so only fall back to the generated default when the
      // field is absent entirely.
      compareAtPrice: kept.compareAtPrice !== undefined ? kept.compareAtPrice : generated.compareAtPrice,
      cost: kept.cost !== undefined ? kept.cost : generated.cost,
      stock: kept.stock,
      ...(kept.resellerPrice !== undefined ? { resellerPrice: kept.resellerPrice } : {}),
      // The image is a pair: the rendered URL and its media-library link. Both
      // are carried together so a surviving combination never loses one half.
      ...(kept.imageUrl !== undefined ? { imageUrl: kept.imageUrl } : {}),
      ...(kept.mediaAssetId !== undefined ? { mediaAssetId: kept.mediaAssetId } : {}),
      ...(kept.isDefault !== undefined ? { isDefault: kept.isDefault } : {}),
    };
  });

  // A surviving combination may carry the default flag; guarantee uniqueness.
  return normalizeDefaultVariant(merged);
}

/**
 * Marks exactly one variant (by stable id) as the default, clearing every
 * other. Passing an id that matches nothing — or `null` — clears the default
 * entirely, which is a valid state.
 *
 * Deliberately keyed on variant id rather than array index: regeneration and
 * reordering both change positions, and the previous variant bug came from
 * exactly that kind of positional assumption.
 */
export function setDefaultVariant(
  variants: ProductVariant[],
  variantId: string | null,
): ProductVariant[] {
  return variants.map((variant) => ({ ...variant, isDefault: variant.id === variantId }));
}
