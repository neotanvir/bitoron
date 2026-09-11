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
 * Builds the variant matrix for the current attributes, preserving admin edits
 * on every combination that survives.
 *
 * Regeneration used to replace `values.variants` wholesale, so re-generating
 * after adding or removing a single option reset the SKU, price and stock of
 * every other row. Combinations are now matched by `combinationKey`, not by
 * array position or the previously index-and-timestamp-based variant id.
 *
 * - Surviving combination → keeps its id, sku, price, compareAtPrice, cost,
 *   stock and imageUrl; adopts the freshly generated `name`/`attributes` so a
 *   case or whitespace correction still reaches the label.
 * - New combination → generated SKU, base price, default stock.
 * - Combination no longer produced → omitted.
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

  return buildCombinations(attributes).map((combo) => {
    const generated = newVariantFor(combo, basePrice, baseSku);
    const kept = previous.get(combinationKey(combo));
    if (!kept) return generated;

    return {
      ...generated,
      id: kept.id,
      sku: kept.sku,
      price: kept.price,
      // compareAtPrice and cost are optional on ProductVariant, and
      // compareAtPrice is legitimately null when the admin cleared it — so
      // only fall back to the generated default when the field is absent.
      compareAtPrice: kept.compareAtPrice !== undefined ? kept.compareAtPrice : generated.compareAtPrice,
      cost: kept.cost !== undefined ? kept.cost : generated.cost,
      stock: kept.stock,
      ...(kept.imageUrl !== undefined ? { imageUrl: kept.imageUrl } : {}),
    };
  });
}
