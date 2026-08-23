import { runWalletProjectionTests } from "../src/lib/finance/WalletProjectionService.test";
import { runSecurityDepositTests } from "../src/lib/finance/securityDeposit.test";
import { runDeliveryZoneRegressionTests } from "../src/lib/delivery/deliveryZone.test";
import { runRbacUnitTests } from "../src/lib/admin/rbac.test";
import { runRoleActionsRulesTests } from "../src/app/actions/admin/roleActions.test";
import { runUserActionsRulesTests } from "../src/app/actions/admin/userActions.test";
import { runOrderLifecycleUnitTests } from "../src/lib/admin/orderLifecycle.test";
import { runOrderServiceRulesTests } from "../src/lib/services/orderService.test";
import { runIdempotencyUnitTests } from "../src/lib/orders/idempotency.test";
import { runTemplateRendererUnitTests } from "../src/lib/email/templateRenderer.test";
import { runEmailServiceUnitTests } from "../src/lib/email/service.test";

async function main() {
  console.log("\n=======================================================");
  console.log("  BITORON CORE AUTOMATED REGRESSION SUITE RUNNER  ");
  console.log("=======================================================\n");

  let hasErrors = false;

  try {
    runRbacUnitTests();
  } catch (error) {
    console.error("❌ RBAC Hierarchy suite failed:", error);
    hasErrors = true;
  }

  try {
    runRoleActionsRulesTests();
  } catch (error) {
    console.error("❌ Role Actions Privilege Boundary suite failed:", error);
    hasErrors = true;
  }

  try {
    runUserActionsRulesTests();
  } catch (error) {
    console.error("❌ User Actions Privilege Boundary suite failed:", error);
    hasErrors = true;
  }

  try {
    runOrderLifecycleUnitTests();
  } catch (error) {
    console.error("❌ Order Lifecycle Matrix suite failed:", error);
    hasErrors = true;
  }

  try {
    runOrderServiceRulesTests();
  } catch (error) {
    console.error("❌ Order Service Status Rules suite failed:", error);
    hasErrors = true;
  }

  try {
    runIdempotencyUnitTests();
  } catch (error) {
    console.error("❌ Idempotency Conflict Helper suite failed:", error);
    hasErrors = true;
  }

  try {
    await runTemplateRendererUnitTests();
  } catch (error) {
    console.error("❌ Template Renderer & Interpolation suite failed:", error);
    hasErrors = true;
  }

  try {
    await runEmailServiceUnitTests();
  } catch (error) {
    console.error("❌ Email Service Error Safety suite failed:", error);
    hasErrors = true;
  }

  try {
    await runWalletProjectionTests();
  } catch (error) {
    console.error("❌ WalletProjectionService suite failed:", error);
    hasErrors = true;
  }

  try {
    await runSecurityDepositTests();
  } catch (error) {
    console.error("❌ SecurityDeposit & Hold Release suite failed:", error);
    hasErrors = true;
  }

  try {
    runDeliveryZoneRegressionTests();
  } catch (error) {
    console.error("❌ DeliveryZone suite failed:", error);
    hasErrors = true;
  }

  if (hasErrors) {
    console.error("\n❌ REGRESSION SUITE FAILED — SEE LOGS ABOVE.\n");
    process.exit(1);
  } else {
    console.log("=======================================================");
    console.log("  🎉 ALL REGRESSION SUITES EXECUTED WITH 100% SUCCESS  ");
    console.log("=======================================================\n");
  }
}

main();
