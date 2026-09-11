import assert from "node:assert";
import { galleryForSelection, initialVariantSelections } from "./productDetail";
import type { GalleryImage, VariantGroup } from "./productDetail";

/**
 * Unit regression tests for the product-page variant gallery: which image leads
 * the gallery for the current selection, and which variant is selected on load.
 */

const gallery: GalleryImage[] = [
  { id: "p1", src: "product-1.jpg", alt: "Product image 1" },
  { id: "p2", src: "product-2.jpg", alt: "Product image 2" },
  { id: "p3", src: "product-3.jpg", alt: "Product image 3" },
];

function groups(
  options: Array<{ id: string; label: string; imageUrl?: string | null; isDefault?: boolean }>,
): VariantGroup[] {
  return [
    {
      id: "variant",
      name: "Option",
      type: "option",
      options: options.map((o) => ({
        id: o.id,
        label: o.label,
        variantId: o.id,
        imageUrl: o.imageUrl ?? null,
        isDefault: Boolean(o.isDefault),
      })),
    },
  ];
}

export function runVariantGalleryUnitTests() {
  console.log("=== PRODUCT PAGE VARIANT GALLERY REGRESSION TESTS ===");

  // 1. A variant with an image leads the gallery; product images are kept.
  {
    const g = groups([
      { id: "v1", label: "Red", imageUrl: "red.jpg" },
      { id: "v2", label: "Blue" },
    ]);
    const result = galleryForSelection(gallery, g, { variant: "v1" });
    assert.strictEqual(result[0].src, "red.jpg", "variant image leads");
    assert.strictEqual(result.length, 4, "all 3 product images retained");
    assert.deepStrictEqual(
      result.slice(1).map((i) => i.src),
      ["product-1.jpg", "product-2.jpg", "product-3.jpg"],
      "product gallery order preserved after the variant image",
    );
    console.log("  ✅ PASS: 1. Variant image leads and the gallery is retained");
  }

  // 2. A variant without an image returns the normal gallery unchanged.
  {
    const g = groups([
      { id: "v1", label: "Red", imageUrl: "red.jpg" },
      { id: "v2", label: "Blue" },
    ]);
    const result = galleryForSelection(gallery, g, { variant: "v2" });
    assert.deepStrictEqual(result, gallery, "unchanged product gallery, same identity of entries");
    assert.strictEqual(result[0].src, "product-1.jpg", "normal main image shown again");
    console.log("  ✅ PASS: 2. Variant without an image returns the normal gallery");
  }

  // 3. Switching variants swaps the leading image.
  {
    const g = groups([
      { id: "v1", label: "Red", imageUrl: "red.jpg" },
      { id: "v2", label: "Blue", imageUrl: "blue.jpg" },
    ]);
    assert.strictEqual(galleryForSelection(gallery, g, { variant: "v1" })[0].src, "red.jpg");
    assert.strictEqual(galleryForSelection(gallery, g, { variant: "v2" })[0].src, "blue.jpg");
    console.log("  ✅ PASS: 3. Switching variants swaps the first gallery image");
  }

  // 4. No duplicate images when the variant image is already in the gallery.
  {
    const g = groups([{ id: "v1", label: "Red", imageUrl: "product-2.jpg" }]);
    const result = galleryForSelection(gallery, g, { variant: "v1" });
    assert.strictEqual(result[0].src, "product-2.jpg", "it leads");
    assert.strictEqual(
      result.filter((i) => i.src === "product-2.jpg").length,
      1,
      "and appears exactly once",
    );
    assert.strictEqual(result.length, 3, "gallery does not grow");
    console.log("  ✅ PASS: 4. No duplicate gallery images");
  }

  // 5. With no selection, the first option is used (existing fallback).
  {
    const g = groups([
      { id: "v1", label: "Red", imageUrl: "red.jpg" },
      { id: "v2", label: "Blue", imageUrl: "blue.jpg" },
    ]);
    assert.strictEqual(galleryForSelection(gallery, g, {})[0].src, "red.jpg");
    console.log("  ✅ PASS: 5. Empty selection falls back to the first option");
  }

  // 6. A product with no variants keeps its gallery untouched.
  {
    assert.deepStrictEqual(galleryForSelection(gallery, [], {}), gallery);
    console.log("  ✅ PASS: 6. Product with no variants is unaffected");
  }

  // 7. Blank/whitespace image URLs are treated as "no image".
  {
    const g = groups([{ id: "v1", label: "Red", imageUrl: "   " }]);
    assert.deepStrictEqual(galleryForSelection(gallery, g, { variant: "v1" }), gallery);
    console.log("  ✅ PASS: 7. Blank variant image URL falls back to the gallery");
  }

  // 8. The default variant is pre-selected on load.
  {
    const g = groups([
      { id: "v1", label: "Red" },
      { id: "v2", label: "Blue", isDefault: true },
      { id: "v3", label: "Green" },
    ]);
    assert.deepStrictEqual(initialVariantSelections(g), { variant: "v2" });
    console.log("  ✅ PASS: 8. Default variant is selected initially");
  }

  // 9. No default variant preserves the previous behaviour (empty selection).
  {
    const g = groups([
      { id: "v1", label: "Red" },
      { id: "v2", label: "Blue" },
    ]);
    assert.deepStrictEqual(initialVariantSelections(g), {}, "no seeded selection");
    // Which means the selector's own first-option fallback still applies.
    assert.strictEqual(galleryForSelection(gallery, g, initialVariantSelections(g))[0].src, "product-1.jpg");
    console.log("  ✅ PASS: 9. No default variant preserves current behaviour");
  }

  // 10. Default variant carrying an image leads the gallery on first load.
  {
    const g = groups([
      { id: "v1", label: "Red", imageUrl: "red.jpg" },
      { id: "v2", label: "Blue", imageUrl: "blue.jpg", isDefault: true },
    ]);
    const selections = initialVariantSelections(g);
    assert.strictEqual(galleryForSelection(gallery, g, selections)[0].src, "blue.jpg");
    console.log("  ✅ PASS: 10. Default variant's image leads on initial load");
  }

  // 11. A default variant without an image shows the normal gallery on load.
  {
    const g = groups([
      { id: "v1", label: "Red", imageUrl: "red.jpg" },
      { id: "v2", label: "Blue", isDefault: true },
    ]);
    const selections = initialVariantSelections(g);
    assert.deepStrictEqual(galleryForSelection(gallery, g, selections), gallery);
    console.log("  ✅ PASS: 11. Default variant without an image uses the normal gallery");
  }

  console.log("=== ALL VARIANT GALLERY TESTS PASSED ===\n");
}

if (require.main === module) {
  try {
    runVariantGalleryUnitTests();
  } catch (err) {
    console.error("❌ VARIANT GALLERY TEST FAILED:", err);
    process.exit(1);
  }
}
