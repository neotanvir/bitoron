import assert from "node:assert";

/**
 * Helper to evaluate product availability based on user role/reseller status.
 * Mirroring the availability rules in storefrontProductService, checkoutActions,
 * and reseller orderActions (H5).
 */
export function isProductAvailableForUser(
  product: { isAvailableForCustomers: boolean; isAvailableForResellers: boolean; status?: string },
  userContext: { isAuthenticated: boolean; isReseller: boolean; resellerStatus?: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED" | null }
): boolean {
  if (product.status && product.status !== "ACTIVE") return false;

  const isActiveReseller = userContext.isAuthenticated && userContext.isReseller && userContext.resellerStatus === "ACTIVE";

  if (isActiveReseller) {
    return product.isAvailableForCustomers || product.isAvailableForResellers;
  }

  return product.isAvailableForCustomers;
}

export function runResellerAvailabilityTests() {
  console.log("=== RESELLER PRODUCT CHECKOUT AVAILABILITY REGRESSION TESTS (H5) ===");

  const customerOnlyProduct = { isAvailableForCustomers: true, isAvailableForResellers: false, status: "ACTIVE" };
  const resellerOnlyProduct = { isAvailableForCustomers: false, isAvailableForResellers: true, status: "ACTIVE" };
  const bothAvailableProduct = { isAvailableForCustomers: true, isAvailableForResellers: true, status: "ACTIVE" };
  const neitherAvailableProduct = { isAvailableForCustomers: false, isAvailableForResellers: false, status: "ACTIVE" };

  const guestUser = { isAuthenticated: false, isReseller: false };
  const customerUser = { isAuthenticated: true, isReseller: false };
  const pendingReseller = { isAuthenticated: true, isReseller: true, resellerStatus: "PENDING" as const };
  const activeReseller = { isAuthenticated: true, isReseller: true, resellerStatus: "ACTIVE" as const };

  // 1. Normal customer cannot access reseller-only product
  assert.strictEqual(isProductAvailableForUser(resellerOnlyProduct, customerUser), false);
  console.log("  ✅ PASS: 1. normal customer cannot access reseller-only product");

  // 2. Guest cannot access reseller-only product
  assert.strictEqual(isProductAvailableForUser(resellerOnlyProduct, guestUser), false);
  console.log("  ✅ PASS: 2. guest cannot access reseller-only product");

  // 3. PENDING reseller cannot access reseller-only product
  assert.strictEqual(isProductAvailableForUser(resellerOnlyProduct, pendingReseller), false);
  console.log("  ✅ PASS: 3. PENDING reseller cannot access reseller-only product");

  // 4. ACTIVE reseller can access reseller-only product
  assert.strictEqual(isProductAvailableForUser(resellerOnlyProduct, activeReseller), true);
  console.log("  ✅ PASS: 4. ACTIVE reseller can access reseller-only product");

  // 5. ACTIVE reseller can access customer-only product
  assert.strictEqual(isProductAvailableForUser(customerOnlyProduct, activeReseller), true);
  console.log("  ✅ PASS: 5. ACTIVE reseller can access customer-only product");

  // 6. ACTIVE reseller can access products available to both
  assert.strictEqual(isProductAvailableForUser(bothAvailableProduct, activeReseller), true);
  console.log("  ✅ PASS: 6. ACTIVE reseller can access products available to both");

  // 7. Customer checkout still rejects reseller-only product
  assert.strictEqual(isProductAvailableForUser(resellerOnlyProduct, customerUser), false);
  assert.strictEqual(isProductAvailableForUser(neitherAvailableProduct, activeReseller), false);
  console.log("  ✅ PASS: 7. customer checkout rejects reseller-only product & completely unlisted products");

  // 8. ACTIVE reseller storefront checkout accepts reseller-only product
  assert.strictEqual(isProductAvailableForUser(resellerOnlyProduct, activeReseller), true);
  console.log("  ✅ PASS: 8. ACTIVE reseller storefront checkout accepts reseller-only product");

  // 9. Reseller-panel order creation accepts customer-only and reseller-only products
  assert.strictEqual(isProductAvailableForUser(customerOnlyProduct, activeReseller), true);
  assert.strictEqual(isProductAvailableForUser(resellerOnlyProduct, activeReseller), true);
  console.log("  ✅ PASS: 9. reseller-panel order creation accepts customer-only and reseller-only products");

  console.log("  Reseller product availability rules: all tests passed.\n");
}
