import assert from "node:assert";
import { resolveDeliveryZone, calculateDeliveryCharge, DEFAULT_DELIVERY_CONFIG } from "./index";

/**
 * Unit regression tests for resolveDeliveryZone and calculateDeliveryCharge.
 */
export function runDeliveryZoneRegressionTests() {
  console.log("=== DELIVERY ZONE RESOLUTION REGRESSION TESTS ===");

  // 1. Inside Dhaka City (District = Dhaka, excluding outer upazilas / peripheral)
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Gulshan"), "insideDhaka");
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Mirpur"), "insideDhaka");
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Dhanmondi"), "insideDhaka");
  assert.strictEqual(resolveDeliveryZone("  DHAKA  ", "Uttara"), "insideDhaka");
  console.log("  ✅ PASS: 1. Inside Dhaka City zone resolution");

  // 2. Dhaka Peripheral (Savar, Keraniganj, Narayanganj)
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Savar"), "dhakaPeripheral");
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Keraniganj"), "dhakaPeripheral");
  assert.strictEqual(resolveDeliveryZone("Narayanganj", "Sadar"), "dhakaPeripheral");
  assert.strictEqual(resolveDeliveryZone("Gazipur", "Savar"), "dhakaPeripheral");
  console.log("  ✅ PASS: 2. Dhaka Peripheral zone resolution");

  // 3. Outer Dhaka Upazilas (Dhamrai, Dohar, Nawabganj)
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Dhamrai"), "outsideDhaka");
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Dohar"), "outsideDhaka");
  assert.strictEqual(resolveDeliveryZone("Dhaka", "Nawabganj"), "outsideDhaka");
  console.log("  ✅ PASS: 3. Outer Dhaka Upazilas (Dhamrai, Dohar, Nawabganj) resolution");

  // 4. Outside Dhaka (All other districts)
  assert.strictEqual(resolveDeliveryZone("Chattogram", "Panchlaish"), "outsideDhaka");
  assert.strictEqual(resolveDeliveryZone("Sylhet", "Sadar"), "outsideDhaka");
  assert.strictEqual(resolveDeliveryZone("Rajshahi", "Boalia"), "outsideDhaka");
  assert.strictEqual(resolveDeliveryZone("Khulna", "Sonadanga"), "outsideDhaka");
  console.log("  ✅ PASS: 4. Outside Dhaka districts resolution");

  // 5. Default Fallbacks & Whitespace Tolerance
  assert.strictEqual(resolveDeliveryZone(""), "outsideDhaka");
  assert.strictEqual(resolveDeliveryZone("   "), "outsideDhaka");
  console.log("  ✅ PASS: 5. Default fallbacks & whitespace tolerance");

  // 6. calculateDeliveryCharge Fee Mapping Checks
  const dhakaRes = calculateDeliveryCharge("Dhaka", "Mirpur");
  assert.strictEqual(dhakaRes.charge, DEFAULT_DELIVERY_CONFIG.insideDhaka.charge);
  assert.strictEqual(dhakaRes.zoneType, "insideDhaka");

  const peripheralRes = calculateDeliveryCharge("Dhaka", "Savar");
  assert.strictEqual(peripheralRes.charge, DEFAULT_DELIVERY_CONFIG.dhakaPeripheral.charge);
  assert.strictEqual(peripheralRes.zoneType, "dhakaPeripheral");

  const outsideRes = calculateDeliveryCharge("Chattogram", "Panchlaish");
  assert.strictEqual(outsideRes.charge, DEFAULT_DELIVERY_CONFIG.outsideDhaka.charge);
  assert.strictEqual(outsideRes.zoneType, "outsideDhaka");
  console.log("  ✅ PASS: 6. Fee calculation mapping checks");

  console.log("✅ ALL DELIVERY ZONE REGRESSION TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runDeliveryZoneRegressionTests();
  } catch (err) {
    console.error("❌ DELIVERY ZONE TEST FAILED:", err);
    process.exit(1);
  }
}
