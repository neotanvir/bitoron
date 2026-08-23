import assert from "node:assert";
import {
  computeImageSyncPlan,
  type ExistingProductImageRow,
  type IncomingProductImage,
} from "./imageSync";

/**
 * Unit regression tests for computeImageSyncPlan product image diffing engine.
 */
export function runImageSyncUnitTests() {
  console.log("=== PRODUCT IMAGE SYNC PLANNER REGRESSION TESTS ===");

  // 1. Existing Images Kept Unchanged
  {
    const existing: ExistingProductImageRow[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", alt: "Main", position: 0, mediaAssetId: "med_1" },
      { id: "img_2", url: "https://cdn.example.com/2.jpg", alt: "Side", position: 1, mediaAssetId: "med_2" },
    ];
    const incoming: IncomingProductImage[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", name: "Main", mediaAssetId: "med_1" },
      { id: "img_2", url: "https://cdn.example.com/2.jpg", name: "Side", mediaAssetId: "med_2" },
    ];

    const plan = computeImageSyncPlan(existing, incoming);
    assert.strictEqual(plan.operations.length, 0, "No operations scheduled for identical images");
    assert.strictEqual(plan.summary.unchanged, 2, "2 images unchanged");
    assert.strictEqual(plan.unmatchedIds.length, 0);
    console.log("  ✅ PASS: 1. Existing images kept unchanged without churn");
  }

  // 2. Reordering Existing Images Updates Position In-Place
  {
    const existing: ExistingProductImageRow[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", alt: "One", position: 0, mediaAssetId: null },
      { id: "img_2", url: "https://cdn.example.com/2.jpg", alt: "Two", position: 1, mediaAssetId: null },
    ];
    const incoming: IncomingProductImage[] = [
      { id: "img_2", url: "https://cdn.example.com/2.jpg", name: "Two" },
      { id: "img_1", url: "https://cdn.example.com/1.jpg", name: "One" },
    ];

    const plan = computeImageSyncPlan(existing, incoming);
    assert.strictEqual(plan.operations.length, 2, "2 position updates scheduled");
    assert.strictEqual(plan.operations[0].op, "update");
    assert.strictEqual(plan.operations[0].id, "img_2");
    assert.strictEqual(plan.operations[0].data.position, 0);
    assert.strictEqual(plan.operations[1].op, "update");
    assert.strictEqual(plan.operations[1].id, "img_1");
    assert.strictEqual(plan.operations[1].data.position, 1);
    console.log("  ✅ PASS: 2. Reordering images updates position in-place with stable IDs");
  }

  // 3. New Image Added
  {
    const existing: ExistingProductImageRow[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", alt: "One", position: 0, mediaAssetId: null },
    ];
    const incoming: IncomingProductImage[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", name: "One" },
      { url: "https://cdn.example.com/3.jpg", name: "New Image", mediaAssetId: "med_3" },
    ];

    const plan = computeImageSyncPlan(existing, incoming);
    assert.strictEqual(plan.operations.length, 1);
    assert.strictEqual(plan.operations[0].op, "create");
    assert.strictEqual(plan.operations[0].data.url, "https://cdn.example.com/3.jpg");
    assert.strictEqual(plan.operations[0].data.position, 1);
    assert.strictEqual(plan.operations[0].data.mediaAssetId, "med_3");
    console.log("  ✅ PASS: 3. Adding new image generates create operation at position 1");
  }

  // 4. Removed Image Triggers Delete Only For Target ID
  {
    const existing: ExistingProductImageRow[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", alt: "One", position: 0, mediaAssetId: null },
      { id: "img_2", url: "https://cdn.example.com/2.jpg", alt: "Two", position: 1, mediaAssetId: null },
    ];
    const incoming: IncomingProductImage[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", name: "One" },
    ];

    const plan = computeImageSyncPlan(existing, incoming);
    assert.strictEqual(plan.operations.length, 1);
    assert.strictEqual(plan.operations[0].op, "delete");
    assert.strictEqual(plan.operations[0].id, "img_2");
    console.log("  ✅ PASS: 4. Removing image schedules delete strictly for removed ID");
  }

  // 5. Foreign / Unmatched Image IDs Captured in unmatchedIds
  {
    const existing: ExistingProductImageRow[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", alt: "One", position: 0, mediaAssetId: null },
    ];
    const incoming: IncomingProductImage[] = [
      { id: "img_1", url: "https://cdn.example.com/1.jpg", name: "One" },
      { id: "img_foreign_999", url: "https://cdn.example.com/foreign.jpg", name: "Foreign" },
    ];

    const plan = computeImageSyncPlan(existing, incoming);
    assert.strictEqual(plan.unmatchedIds.length, 1);
    assert.strictEqual(plan.unmatchedIds[0], "img_foreign_999");
    assert.strictEqual(plan.operations.find((op) => op.op === "create") !== undefined, true, "Creates new image for unmatched ID");
    console.log("  ✅ PASS: 5. Unmatched foreign IDs captured for server action rejection guard");
  }

  // 6. Empty Gallery Behavior
  {
    const plan = computeImageSyncPlan([], []);
    assert.strictEqual(plan.operations.length, 0);
    assert.strictEqual(plan.summary.unchanged, 0);
    assert.strictEqual(plan.unmatchedIds.length, 0);
    console.log("  ✅ PASS: 6. Empty gallery produces zero operations");
  }

  console.log("✅ ALL IMAGE SYNC PLANNER TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runImageSyncUnitTests();
  } catch (err) {
    console.error("❌ IMAGE SYNC TEST FAILED:", err);
    process.exit(1);
  }
}
