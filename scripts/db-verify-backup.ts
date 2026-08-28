import { prisma } from "../src/lib/prisma";
import fs from "fs";
import path from "path";
import { resolveBackupStorageDir } from "../src/lib/backup/storagePath";

export async function verifyDatabaseBackup(targetTimestamp?: string, customBackupDir?: string) {
  const backupDir = resolveBackupStorageDir(customBackupDir);

  console.log("=======================================================");
  console.log("  🔍 BITORON.BD BACKUP VERIFICATION UTILITY");
  console.log("=======================================================");
  console.log(`Backup Directory: ${backupDir}`);

  if (!fs.existsSync(backupDir)) {
    throw new Error(`Backup directory does not exist: ${backupDir}`);
  }

  // Find metadata file
  const files = fs.readdirSync(backupDir);
  const metadataFiles = files
    .filter((f) => f.startsWith("bitoron_prod_metadata_") && f.endsWith(".json"))
    .sort()
    .reverse();

  if (metadataFiles.length === 0) {
    throw new Error(`No backup metadata files found in directory: ${backupDir}`);
  }

  let selectedMetaFile = metadataFiles[0];
  if (targetTimestamp) {
    const match = metadataFiles.find((f) => f.includes(targetTimestamp));
    if (match) selectedMetaFile = match;
  }

  const metaPath = path.join(backupDir, selectedMetaFile);
  console.log(`Verifying Metadata: ${metaPath}`);

  const metadataRaw = fs.readFileSync(metaPath, "utf8");
  const metadata = JSON.parse(metadataRaw);

  const verificationResults: Array<{ check: string; status: "PASS" | "FAIL"; details: string }> = [];

  // Check 1: SQL Dump File Verification
  if (metadata.sqlBackupFile) {
    const sqlPath = path.join(backupDir, metadata.sqlBackupFile);
    if (fs.existsSync(sqlPath)) {
      const stats = fs.statSync(sqlPath);
      if (stats.size > 0) {
        verificationResults.push({
          check: "SQL Dump Existence & Non-Zero Size",
          status: "PASS",
          details: `File: ${metadata.sqlBackupFile} (${(stats.size / 1024).toFixed(2)} KB)`,
        });
      } else {
        verificationResults.push({
          check: "SQL Dump Existence & Non-Zero Size",
          status: "FAIL",
          details: `File ${metadata.sqlBackupFile} exists but is empty (0 bytes).`,
        });
      }
    } else {
      verificationResults.push({
        check: "SQL Dump Existence & Non-Zero Size",
        status: "FAIL",
        details: `File ${metadata.sqlBackupFile} missing from backup directory.`,
      });
    }
  } else {
    verificationResults.push({
      check: "SQL Dump Existence & Non-Zero Size",
      status: "PASS",
      details: "SQL dump skipped; JSON snapshot used.",
    });
  }

  // Check 2: JSON Snapshot File Verification
  const jsonPath = path.join(backupDir, metadata.jsonBackupFile);
  if (fs.existsSync(jsonPath)) {
    const stats = fs.statSync(jsonPath);
    if (stats.size > 0) {
      verificationResults.push({
        check: "JSON Snapshot Existence & Non-Zero Size",
        status: "PASS",
        details: `File: ${metadata.jsonBackupFile} (${(stats.size / 1024).toFixed(2)} KB)`,
      });
    } else {
      verificationResults.push({
        check: "JSON Snapshot Existence & Non-Zero Size",
        status: "FAIL",
        details: `File ${metadata.jsonBackupFile} exists but is empty (0 bytes).`,
      });
    }
  } else {
    verificationResults.push({
      check: "JSON Snapshot Existence & Non-Zero Size",
      status: "FAIL",
      details: `File ${metadata.jsonBackupFile} missing from backup directory.`,
    });
  }

  // Check 3: Current Database Row Counts vs Metadata Verification
  console.log("\nVerifying live database row counts against metadata backup baseline...");
  const currentLiveCounts: Record<string, number> = {
    users: await prisma.user.count(),
    accounts: await prisma.account.count(),
    sessions: await prisma.session.count(),
    verifications: await prisma.verification.count(),
    rateLimits: await prisma.rateLimit.count(),
    roles: await prisma.role.count(),
    permissions: await prisma.permission.count(),
    userRoles: await prisma.userRole.count(),
    rolePermissions: await prisma.rolePermission.count(),
    products: await prisma.product.count(),
    productImages: await prisma.productImage.count(),
    productVariants: await prisma.productVariant.count(),
    inventories: await prisma.inventory.count(),
    inventoryLogs: await prisma.inventoryLog.count(),
    mediaAssets: await prisma.mediaAsset.count(),
    mediaFolders: await prisma.mediaFolder.count(),
    categories: await prisma.category.count(),
    brands: await prisma.brand.count(),
    orders: await prisma.order.count(),
    orderItems: await prisma.orderItem.count(),
    orderTimelines: await prisma.orderTimeline.count(),
    orderNotes: await prisma.orderNote.count(),
    resellers: await prisma.reseller.count(),
    wallets: await prisma.wallet.count(),
    walletTransactions: await prisma.walletTransaction.count(),
    depositRequests: await prisma.depositRequest.count(),
    withdrawalRequests: await prisma.withdrawalRequest.count(),
    systemSettings: await prisma.systemSetting.count(),
    coupons: await prisma.coupon.count(),
    emailTemplates: await prisma.emailTemplate.count(),
    auditLogs: await prisma.auditLog.count(),
  };

  let rowCountMismatchCount = 0;
  const backupRowCounts: Record<string, number> = metadata.rowCounts || {};

  for (const [table, backupCount] of Object.entries(backupRowCounts)) {
    const liveCount = currentLiveCounts[table] ?? 0;
    if (liveCount < backupCount) {
      rowCountMismatchCount++;
      console.error(
        `❌ CRITICAL ROW LOSS DETECTED on table '${table}': Backup has ${backupCount} rows, Live DB has ${liveCount} rows!`
      );
    } else {
      console.log(`  ✓ Table '${table}': Backup = ${backupCount}, Live DB = ${liveCount}`);
    }
  }

  if (rowCountMismatchCount === 0) {
    verificationResults.push({
      check: "Database Row Integrity Guard",
      status: "PASS",
      details: "Live database contains all rows recorded in backup (0 data loss).",
    });
  } else {
    verificationResults.push({
      check: "Database Row Integrity Guard",
      status: "FAIL",
      details: `${rowCountMismatchCount} table(s) show row count reduction compared to backup!`,
    });
  }

  // Summary Report
  console.log("\n=======================================================");
  console.log("  📊 BACKUP VERIFICATION REPORT SUMMARY");
  console.log("=======================================================");
  
  let hasFailures = false;
  for (const res of verificationResults) {
    const symbol = res.status === "PASS" ? "✅" : "❌";
    console.log(`${symbol} [${res.status}] ${res.check}: ${res.details}`);
    if (res.status === "FAIL") hasFailures = true;
  }

  if (hasFailures) {
    console.error("\n❌ BACKUP VERIFICATION FAILED! Do not proceed with deployment until resolved.");
    process.exitCode = 1;
  } else {
    console.log("\n🎉 ALL BACKUP VERIFICATION CHECKS PASSED SUCCESSFULLY!");
  }

  return { verified: !hasFailures, results: verificationResults };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const targetTimestamp = args[0];
  verifyDatabaseBackup(targetTimestamp)
    .catch((e) => {
      console.error("❌ Verification execution error:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
