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
import { runImageSyncUnitTests } from "../src/lib/admin/products/imageSync.test";
import { runVariantMatrixUnitTests } from "../src/lib/admin/products/variantMatrix.test";
import { runVariantGalleryUnitTests } from "../src/lib/productDetailVariantGallery.test";
import { runReviewRulesUnitTests } from "../src/lib/reviews/reviewRules.test";
import { runHomepagePlacementUnitTests } from "../src/lib/homepage/productPlacement.test";
import { runMediaResolverUnitTests } from "../src/lib/media/resolver.test";
import { runProductFolderUnitTests } from "../src/lib/media/productFolder.test";
import { runEarlySettlementUnitTests } from "../src/lib/finance/earlySettlement.test";
import { runSeoUnitTests } from "../src/lib/seo.test";
import { runThemeUnitTests } from "../src/lib/theme/themeSettings.test";
import { runCartVariantOperationTests } from "../src/lib/cart/operations.test";
import { runCheckoutServerValidationTests } from "../src/lib/checkout/validationServer.test";
import { runCouponPerUserLimitTests } from "../src/lib/checkout/couponRules.test";
import { runStorefrontViewerPricingTests } from "../src/lib/services/storefrontPricing.test";
import { runRelatedProductsTests } from "../src/lib/services/relatedProducts.test";
import { runCatalogImagePayloadTests } from "../src/lib/services/catalogImagePayload.test";
import { runAuthConfigGuardTests } from "../src/lib/auth/authConfigGuards.test";
import { runSessionBootstrapTests } from "../src/lib/auth/sessionBootstrap.test";
import { runPublicCatalogCacheTests } from "../src/lib/cache/publicCatalogCache.test";
import { runTestimonialsLcpGuardTests } from "../src/components/home/testimonialsLcp.test";
import { runHeroResponsiveTests } from "../src/components/home/heroResponsive.test";
import { runHomepageRailsTests } from "../src/lib/services/homepageRails.test";
import { runResellerAvailabilityTests } from "../src/lib/services/resellerAvailability.test";
import { runBuyNowSynchronousPersistenceTests } from "../src/components/cart/buyNowSynchronousPersistence.test";
import { runReservedStockDeductionTests } from "../src/lib/inventory/reservedStock.test";
import { runRegistrationValidationTests } from "../src/lib/auth/registrationValidation.test";
import { runManualCreditUnitTests } from "../src/lib/finance/manualCredit.test";
import { runResellerFormModalGuardTests } from "../src/components/admin/resellers/resellerFormModal.test";
import { runFinanceActionsGuardTests } from "../src/app/actions/admin/financeActions.test";
import { runResellerAdminActionsGuardTests } from "../src/app/actions/admin/resellerAdminActions.test";
import { runOrderUserIdResolutionGuardTests } from "../src/lib/checkout/orderUserIdResolution.test";
import { runRedirectParamTests } from "../src/lib/auth/redirectParam.test";
import { runRateLimitTests } from "../src/lib/rateLimit.test";
import { runResellerPriceSnapshotTests } from "../src/lib/services/resellerPriceSnapshot.test";
import { runCheckoutErrorSanitizerTests } from "../src/lib/checkout/errorSanitizer.test";
import { runOffsiteTests } from "../src/lib/backup/offsite.test";
import { runBackupVerificationTests } from "../src/lib/backup/verify.test";
import { runBackupPathTests } from "../src/lib/backup/paths.test";
import { runRetentionPolicyTests } from "../src/lib/backup/retention.test";
import { runBackupSchedulerConfigTests } from "../src/lib/backup/scheduler.test";
import { runBackupConnectionStringTests } from "./db-backup.test";
import { runIntegrationTestDbGuardTests } from "./integration-test-db.test";
import { runRestoreCodeTests } from "../src/lib/backup/restoreCode.test";
import { runBackupActionsRbacGuardTests } from "../src/app/actions/admin/backupActions.test";
import { runSanitizeErrorTests } from "../src/lib/backup/sanitizeError.test";
import { runCredentialHandlingGuardTests } from "../src/lib/backup/credentialHandling.test";
import { runRestoreTimestampGuardTests } from "../src/lib/backup/restoreEngine.test";
import { runRestoreRequestAlertTests } from "../src/lib/backup/notifications.test";
import { runBackupDeletionGuardTests } from "../src/lib/backup/deletionGuard.test";
import { runHomepageSliderUnitTests } from "../src/lib/homepage/cmsSettings.test";
import { runCloudinaryTransformTests } from "../src/lib/media/cloudinaryTransform.test";
import { runProductSaveFeedbackGuardTests } from "../src/components/admin/products/productSaveFeedback.test";
import { runServiceWorkerBehaviorTests } from "../src/components/pwa/sw-behavior.test";
import { runInstallPromptDetectionTests } from "../src/lib/pwa/installDetection.test";

async function main() {
  console.log("\n=======================================================");
  console.log("  BITORON CORE AUTOMATED REGRESSION SUITE RUNNER  ");
  console.log("=======================================================\n");

  let hasErrors = false;

  try {
    runHomepageSliderUnitTests();
  } catch (error) {
    console.error("❌ Homepage Slider suite failed:", error);
    hasErrors = true;
  }

  try {
    runCloudinaryTransformTests();
  } catch (error) {
    console.error("❌ Cloudinary Transform suite failed:", error);
    hasErrors = true;
  }

  try {
    runProductSaveFeedbackGuardTests();
  } catch (error) {
    console.error("❌ Product Save Feedback suite failed:", error);
    hasErrors = true;
  }

  try {
    await runServiceWorkerBehaviorTests();
  } catch (error) {
    console.error("❌ Service Worker Behavior suite failed:", error);
    hasErrors = true;
  }

  try {
    runInstallPromptDetectionTests();
  } catch (error) {
    console.error("❌ Install Prompt Detection suite failed:", error);
    hasErrors = true;
  }

  try {
    await runOffsiteTests();
  } catch (error) {
    console.error("❌ Offsite (Hostinger SFTP) suite failed:", error);
    hasErrors = true;
  }

  try {
    await runBackupVerificationTests();
  } catch (error) {
    console.error("❌ Backup Verification suite failed:", error);
    hasErrors = true;
  }

  try {
    runBackupPathTests();
  } catch (error) {
    console.error("❌ Backup Filesystem Confinement suite failed:", error);
    hasErrors = true;
  }

  try {
    runRetentionPolicyTests();
  } catch (error) {
    console.error("❌ Backup Retention Policy suite failed:", error);
    hasErrors = true;
  }

  try {
    runBackupSchedulerConfigTests();
  } catch (error) {
    console.error("❌ Backup Scheduler & Configuration suite failed:", error);
    hasErrors = true;
  }

  try {
    runBackupConnectionStringTests();
  } catch (error) {
    console.error("❌ Backup Connection-String suite failed:", error);
    hasErrors = true;
  }

  try {
    await runIntegrationTestDbGuardTests();
  } catch (error) {
    console.error("❌ Integration Test Database Boundary suite failed:", error);
    hasErrors = true;
  }

  try {
    runRestoreCodeTests();
  } catch (error) {
    console.error("❌ Restore Authorization Code suite failed:", error);
    hasErrors = true;
  }

  try {
    runBackupActionsRbacGuardTests();
  } catch (error) {
    console.error("❌ Backup Actions RBAC Source-Guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runSanitizeErrorTests();
  } catch (error) {
    console.error("❌ Restore Error Sanitizer suite failed:", error);
    hasErrors = true;
  }

  try {
    runCredentialHandlingGuardTests();
  } catch (error) {
    console.error("❌ Credential Handling Source-Guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runRestoreTimestampGuardTests();
  } catch (error) {
    console.error("❌ Restore Timestamp Source-Guard suite failed:", error);
    hasErrors = true;
  }

  try {
    await runRestoreRequestAlertTests();
  } catch (error) {
    console.error("❌ Restore Request Alert suite failed:", error);
    hasErrors = true;
  }

  try {
    runBackupDeletionGuardTests();
  } catch (error) {
    console.error("❌ Backup Deletion Guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runCheckoutErrorSanitizerTests();
  } catch (error) {
    console.error("❌ Checkout Error Sanitizer suite failed:", error);
    hasErrors = true;
  }

  try {
    runResellerPriceSnapshotTests();
  } catch (error) {
    console.error("❌ Reseller Price Snapshot suite failed:", error);
    hasErrors = true;
  }

  try {
    runRedirectParamTests();
  } catch (error) {
    console.error("❌ Redirect Param suite failed:", error);
    hasErrors = true;
  }

  try {
    await runEarlySettlementUnitTests();
  } catch (error) {
    console.error("❌ Reseller Early Settlement suite failed:", error);
    hasErrors = true;
  }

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
    runImageSyncUnitTests();
  } catch (error) {
    console.error("❌ Product Image Sync Planner suite failed:", error);
    hasErrors = true;
  }

  try {
    runVariantMatrixUnitTests();
  } catch (error) {
    console.error("❌ Product Variant Matrix suite failed:", error);
    hasErrors = true;
  }

  try {
    runVariantGalleryUnitTests();
  } catch (error) {
    console.error("❌ Product Page Variant Gallery suite failed:", error);
    hasErrors = true;
  }

  try {
    runReviewRulesUnitTests();
  } catch (error) {
    console.error("❌ Review Rules suite failed:", error);
    hasErrors = true;
  }

  try {
    runHomepagePlacementUnitTests();
  } catch (error) {
    console.error("❌ Homepage Product Placement suite failed:", error);
    hasErrors = true;
  }

  try {
    runMediaResolverUnitTests();
  } catch (error) {
    console.error("❌ Media URL Resolver suite failed:", error);
    hasErrors = true;
  }

  try {
    runProductFolderUnitTests();
  } catch (error) {
    console.error("❌ Product Cloudinary Folder suite failed:", error);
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

  try {
    runSeoUnitTests();
  } catch (error) {
    console.error("❌ SEO & Tracking Settings suite failed:", error);
    hasErrors = true;
  }

  try {
    runThemeUnitTests();
  } catch (error) {
    console.error("❌ Theme & Branding Settings suite failed:", error);
    hasErrors = true;
  }

  try {
    runCartVariantOperationTests();
  } catch (error) {
    console.error("❌ Cart Variant Operations suite failed:", error);
    hasErrors = true;
  }

  try {
    runCheckoutServerValidationTests();
  } catch (error) {
    console.error("❌ Checkout Server-Side Validation suite failed:", error);
    hasErrors = true;
  }

  try {
    runCouponPerUserLimitTests();
  } catch (error) {
    console.error("❌ Coupon Per-User Limit suite failed:", error);
    hasErrors = true;
  }

  try {
    runStorefrontViewerPricingTests();
  } catch (error) {
    console.error("❌ Storefront Viewer Pricing suite failed:", error);
    hasErrors = true;
  }

  try {
    runRelatedProductsTests();
  } catch (error) {
    console.error("❌ Related Products scoped query suite failed:", error);
    hasErrors = true;
  }

  try {
    runCatalogImagePayloadTests();
  } catch (error) {
    console.error("❌ Catalog Image Payload suite failed:", error);
    hasErrors = true;
  }

  try {
    runSessionBootstrapTests();
  } catch (error) {
    console.error("❌ Guest Session Bootstrap suite failed:", error);
    hasErrors = true;
  }

  try {
    runPublicCatalogCacheTests();
  } catch (error) {
    console.error("❌ Public Catalog Cache suite failed:", error);
    hasErrors = true;
  }

  try {
    runTestimonialsLcpGuardTests();
  } catch (error) {
    console.error("❌ Homepage Mobile LCP guard suite failed:", error);
    hasErrors = true;
  }

  try {
    await runHeroResponsiveTests();
  } catch (error) {
    console.error("❌ Hero Responsive Image suite failed:", error);
    hasErrors = true;
  }

  try {
    runAuthConfigGuardTests();
  } catch (error) {
    console.error("❌ Auth Config Guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runHomepageRailsTests();
  } catch (error) {
    console.error("❌ Homepage Rail Hydration suite failed:", error);
    hasErrors = true;
  }

  try {
    runResellerAvailabilityTests();
  } catch (error) {
    console.error("❌ Reseller Product Checkout Availability suite failed:", error);
    hasErrors = true;
  }

  try {
    runBuyNowSynchronousPersistenceTests();
  } catch (error) {
    console.error("❌ Buy Now Synchronous Persistence suite failed:", error);
    hasErrors = true;
  }

  try {
    runReservedStockDeductionTests();
  } catch (error) {
    console.error("❌ Reserved Stock Deduction suite failed:", error);
    hasErrors = true;
  }

  try {
    runRegistrationValidationTests();
  } catch (error) {
    console.error("❌ Registration Server Validation suite failed:", error);
    hasErrors = true;
  }

  try {
    runManualCreditUnitTests();
  } catch (error) {
    console.error("❌ Manual Wallet Credit (Phase A) suite failed:", error);
    hasErrors = true;
  }

  try {
    runResellerFormModalGuardTests();
  } catch (error) {
    console.error("❌ Reseller Form Modal (Phase A) guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runFinanceActionsGuardTests();
  } catch (error) {
    console.error("❌ Finance Actions (Phase A) guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runResellerAdminActionsGuardTests();
  } catch (error) {
    console.error("❌ Reseller Admin Actions (Phase A) guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runOrderUserIdResolutionGuardTests();
  } catch (error) {
    console.error("❌ Order userId Resolution (Phase A) guard suite failed:", error);
    hasErrors = true;
  }

  try {
    runRateLimitTests();
  } catch (error) {
    console.error("❌ M5 Rate Limiter suite failed:", error);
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
