import assert from "node:assert";
import { slugifyFolderName, composeProductCloudinaryFolder } from "./productFolder";

/**
 * Unit regression tests for Cloudinary product folder composition and slugification rules.
 */
export function runProductFolderUnitTests() {
  console.log("=== PRODUCT CLOUDINARY FOLDER COMPOSITION REGRESSION TESTS ===");

  // 1. Normal Product Folder Composition
  {
    const folder = composeProductCloudinaryFolder("prd_101", "RGB Sunset Projection Lamp", false);
    assert.strictEqual(folder, "bitoron/products/prd_101-rgb-sunset-projection-lamp");
    console.log("  ✅ PASS: 1. Normal product folder composition (id + slug)");
  }

  // 2. Product ID Equals Slug (No Duplication Invariant)
  {
    const folder = composeProductCloudinaryFolder("usb-desk-fan-pro", "USB Desk Fan Pro", false);
    assert.strictEqual(folder, "bitoron/products/usb-desk-fan-pro", "No id-id duplication when id equals slug");
    console.log("  ✅ PASS: 2. Product ID matching slug uses bare folder without duplication");
  }

  // 3. Special Characters and Whitespace Handling
  {
    const slug = slugifyFolderName("Wireless Earbuds (Noise-Cancelling) & Case #1!");
    assert.strictEqual(slug, "wireless-earbuds-noise-cancelling-case-1");

    const folder = composeProductCloudinaryFolder("prd_202", "Wireless Earbuds (Noise-Cancelling) & Case #1!", false);
    assert.strictEqual(folder, "bitoron/products/prd_202-wireless-earbuds-noise-cancelling-case-1");
    console.log("  ✅ PASS: 3. Special characters & symbols slugified safely");
  }

  // 4. Existing Bare Folder Assets Adopt Bare Folder
  {
    const folder = composeProductCloudinaryFolder("prd_303", "RGB Sunset Lamp", true);
    assert.strictEqual(folder, "bitoron/products/prd_303", "Existing bare folder assets adopt bare path");
    console.log("  ✅ PASS: 4. Existing bare folder assets adopt bare folder path");
  }

  // 5. Empty or Non-Alphanumeric Product Name Fallback
  {
    const folder = composeProductCloudinaryFolder("prd_404", "!!! ***", false);
    assert.strictEqual(folder, "bitoron/products/prd_404", "Empty slug falls back to bare folder");
    console.log("  ✅ PASS: 5. Empty slug falls back to bare folder");
  }

  console.log("✅ ALL PRODUCT CLOUDINARY FOLDER TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runProductFolderUnitTests();
  } catch (err) {
    console.error("❌ PRODUCT FOLDER TEST FAILED:", err);
    process.exit(1);
  }
}
