import { prisma } from "../src/lib/prisma";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { compressFileGzip, uploadBackupToHostingerSftp } from "./hostinger-sftp";
import { splitConnectionCredential } from "../src/lib/backup/pgConnection";
import { resolveBackupStorageDir } from "../src/lib/backup/storagePath";

/**
 * Resolves the backup connection string from approved environment
 * configuration ONLY. SECURITY: there is deliberately no hardcoded fallback —
 * the production credential that used to live here was committed (9210d31)
 * and exposed in git history, forcing a password rotation. Never reintroduce
 * an embedded connection string.
 */
export function resolveBackupConnectionString(
  env: Record<string, string | undefined> = process.env,
): string {
  const url = (env.DIRECT_URL || env.DATABASE_URL || "").trim();
  if (!url) {
    throw new Error(
      "[db-backup] Missing required environment configuration: set DIRECT_URL " +
        "(preferred — direct :5432 session connection) or DATABASE_URL before running a backup. " +
        "For safety there is no built-in fallback; credentials must never be hardcoded.",
    );
  }
  return url;
}

export interface BackupIndexEntry {
  timestamp: string;
  timestampId: string;
  gitCommit: string;
  dbHost: string;
  projectRef: string;
  sqlBackupFile: string | null;
  compressedSqlBackupFile: string | null;
  jsonBackupFile: string;
  metadataFile: string;
  totalSizeKb: number;
  status: "ACTIVE" | "ARCHIVED";
}

export async function createDatabaseBackup(options?: {
  customBackupDir?: string;
  confirmDeleteOld?: boolean;
}) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = resolveBackupStorageDir(options?.customBackupDir);

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const sqlBackupFile = `bitoron_prod_dump_${timestamp}.sql`;
  const jsonBackupFile = `bitoron_prod_data_${timestamp}.json`;
  const metadataFile = `bitoron_prod_metadata_${timestamp}.json`;
  const indexFile = "backup_index.json";

  const sqlBackupPath = path.join(backupDir, sqlBackupFile);
  const jsonBackupPath = path.join(backupDir, jsonBackupFile);
  const metaPath = path.join(backupDir, metadataFile);
  const indexPath = path.join(backupDir, indexFile);

  console.log("=======================================================");
  console.log("  📦 BITORON.BD PRODUCTION DATABASE BACKUP UTILITY");
  console.log("=======================================================");
  console.log(`Timestamp:        ${timestamp}`);
  console.log(`Backup Directory: ${backupDir}`);

  // 1. PostgreSQL Binary Dump (pg_dump)
  const connectionString = resolveBackupConnectionString();

  const cleanConnString = connectionString.replace(/[\?&]pgbouncer=true/gi, "");
  // Password goes through PGPASSWORD, never the command line — a
  // command-line argument is visible to other processes on the machine
  // (tasklist/ps/Task Manager) for as long as pg_dump is running, win or
  // fail. See src/lib/backup/pgConnection.ts's header for detail.
  const { credentialFreeUrl, password } = splitConnectionCredential(cleanConnString);

  const pgDumpCandidates = [
    `"C:\\Program Files\\PostgreSQL\\17\\bin\\pg_dump.exe"`,
    `"C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe"`,
    `"C:\\Program Files\\PostgreSQL\\15\\bin\\pg_dump.exe"`,
    `pg_dump`,
  ];

  let pgDumpSuccess = false;
  for (const dumpCmd of pgDumpCandidates) {
    try {
      console.log(`Attempting PostgreSQL binary dump via: ${dumpCmd}...`);
      execSync(`${dumpCmd} --dbname="${credentialFreeUrl}" --clean --if-exists --file="${sqlBackupPath}"`, {
        stdio: "inherit",
        env: { ...process.env, PGPASSWORD: password },
      });
      console.log(`✅ SQL Dump created successfully: ${sqlBackupPath}`);
      pgDumpSuccess = true;
      break;
    } catch {
      // Try next candidate
    }
  }

  if (!pgDumpSuccess) {
    console.warn("⚠️ pg_dump binary unavailable in PATH or PostgreSQL folder. Relying on JSON snapshot.");
  }

  // Gzip Compress SQL dump if generated successfully
  let compressedSqlPath: string | null = null;
  let compressedSqlFile: string | null = null;

  if (pgDumpSuccess && fs.existsSync(sqlBackupPath)) {
    try {
      console.log("Compressing SQL dump with Gzip...");
      compressedSqlPath = await compressFileGzip(sqlBackupPath);
      compressedSqlFile = path.basename(compressedSqlPath);
      const rawSize = fs.statSync(sqlBackupPath).size;
      const gzSize = fs.statSync(compressedSqlPath).size;
      console.log(
        `✅ SQL Dump compressed: ${compressedSqlFile} (${(gzSize / 1024).toFixed(2)} KB, original ${(rawSize / 1024).toFixed(2)} KB)`,
      );
    } catch (err) {
      console.error("⚠️ Failed to compress SQL dump:", err);
    }
  }

  // 2. Structured JSON Snapshot & Table Row Counts
  console.log("Exporting structured JSON snapshot of all database tables...");

  const tablesToBackup = {
    users: await prisma.user.findMany(),
    accounts: await prisma.account.findMany(),
    sessions: await prisma.session.findMany(),
    verifications: await prisma.verification.findMany(),
    rateLimits: await prisma.rateLimit.findMany(),
    roles: await prisma.role.findMany(),
    permissions: await prisma.permission.findMany(),
    userRoles: await prisma.userRole.findMany(),
    rolePermissions: await prisma.rolePermission.findMany(),
    products: await prisma.product.findMany(),
    productImages: await prisma.productImage.findMany(),
    productVariants: await prisma.productVariant.findMany(),
    inventories: await prisma.inventory.findMany(),
    inventoryLogs: await prisma.inventoryLog.findMany(),
    mediaAssets: await prisma.mediaAsset.findMany(),
    mediaFolders: await prisma.mediaFolder.findMany(),
    categories: await prisma.category.findMany(),
    brands: await prisma.brand.findMany(),
    orders: await prisma.order.findMany(),
    orderItems: await prisma.orderItem.findMany(),
    orderTimelines: await prisma.orderTimeline.findMany(),
    orderNotes: await prisma.orderNote.findMany(),
    resellers: await prisma.reseller.findMany(),
    wallets: await prisma.wallet.findMany(),
    walletTransactions: await prisma.walletTransaction.findMany(),
    depositRequests: await prisma.depositRequest.findMany(),
    withdrawalRequests: await prisma.withdrawalRequest.findMany(),
    systemSettings: await prisma.systemSetting.findMany(),
    coupons: await prisma.coupon.findMany(),
    emailTemplates: await prisma.emailTemplate.findMany(),
    auditLogs: await prisma.auditLog.findMany(),
  };

  const rowCounts = Object.fromEntries(
    Object.entries(tablesToBackup).map(([key, records]) => [key, records.length])
  );

  const bigIntReplacer = (_key: string, value: unknown) =>
    typeof value === "bigint" ? value.toString() : value;

  fs.writeFileSync(jsonBackupPath, JSON.stringify(tablesToBackup, bigIntReplacer, 2));
  console.log(`✅ JSON Snapshot created successfully: ${jsonBackupPath}`);

  // Same __dirname-climbing bug fixed above for backupDir applied here too —
  // this was silently falling back to gitCommit "unknown" whenever run from
  // inside the bundled Next.js server (the failure was silent because it's
  // caught, unlike the mkdir failure on backupDir).
  let gitCommit = "unknown";
  try {
    gitCommit = execSync("git rev-parse --short HEAD", { cwd: process.cwd(), encoding: "utf8" }).trim();
  } catch {
    // Ignore
  }

  let dbHost = "unknown";
  let projectRef = "unknown";
  try {
    const urlObj = new URL(connectionString);
    dbHost = urlObj.hostname;
    projectRef = dbHost.split(".")[0] || "unknown";
  } catch {
    // Ignore
  }

  // Calculate file sizes
  let totalSizeBytes = fs.statSync(jsonBackupPath).size;
  if (compressedSqlPath && fs.existsSync(compressedSqlPath)) {
    totalSizeBytes += fs.statSync(compressedSqlPath).size;
  } else if (pgDumpSuccess && fs.existsSync(sqlBackupPath)) {
    totalSizeBytes += fs.statSync(sqlBackupPath).size;
  }
  const totalSizeKb = Math.round(totalSizeBytes / 1024);

  const metadata = {
    timestamp: new Date().toISOString(),
    timestampId: timestamp,
    gitCommit,
    dbHost,
    projectRef,
    sqlBackupFile: pgDumpSuccess ? sqlBackupFile : null,
    compressedSqlBackupFile: compressedSqlFile,
    jsonBackupFile,
    metadataFile,
    totalSizeKb,
    rowCounts,
  };

  fs.writeFileSync(metaPath, JSON.stringify(metadata, bigIntReplacer, 2));
  console.log(`✅ Metadata created successfully: ${metaPath}`);

  // 3. Update Retention Index Log
  let backupIndex: BackupIndexEntry[] = [];
  if (fs.existsSync(indexPath)) {
    try {
      backupIndex = JSON.parse(fs.readFileSync(indexPath, "utf8"));
    } catch {
      backupIndex = [];
    }
  }

  const newIndexEntry: BackupIndexEntry = {
    timestamp: metadata.timestamp,
    timestampId: timestamp,
    gitCommit,
    dbHost,
    projectRef,
    sqlBackupFile: metadata.sqlBackupFile,
    compressedSqlBackupFile: metadata.compressedSqlBackupFile,
    jsonBackupFile,
    metadataFile,
    totalSizeKb,
    status: "ACTIVE",
  };

  backupIndex.unshift(newIndexEntry);
  fs.writeFileSync(indexPath, JSON.stringify(backupIndex, null, 2));
  console.log(`✅ Backup Index updated: ${indexPath} (${backupIndex.length} total recorded)`);

  // 4. Retention Policy Check (Keep latest 7 backups)
  const RETENTION_LIMIT = 7;
  const activeBackups = backupIndex.filter((b) => b.status === "ACTIVE");

  if (activeBackups.length > RETENTION_LIMIT) {
    const overflowCount = activeBackups.length - RETENTION_LIMIT;
    const candidatesForPurge = activeBackups.slice(RETENTION_LIMIT);

    console.log("\n=======================================================");
    console.log(`  ⚠️ RETENTION NOTICE: ${activeBackups.length} active backups exist (Limit: ${RETENTION_LIMIT})`);
    console.log("=======================================================");
    console.log(`Found ${overflowCount} older backup(s) exceeding retention limit:`);

    candidatesForPurge.forEach((b, idx) => {
      console.log(
        `  ${idx + 1}. Timestamp: ${b.timestampId} | Commit: ${b.gitCommit} | Size: ${b.totalSizeKb} KB`
      );
    });

    if (options?.confirmDeleteOld) {
      console.log("\nDeleting older backups as requested (--confirm-delete)...");
      for (const b of candidatesForPurge) {
        if (b.sqlBackupFile && fs.existsSync(path.join(backupDir, b.sqlBackupFile))) {
          fs.unlinkSync(path.join(backupDir, b.sqlBackupFile));
        }
        if (b.compressedSqlBackupFile && fs.existsSync(path.join(backupDir, b.compressedSqlBackupFile))) {
          fs.unlinkSync(path.join(backupDir, b.compressedSqlBackupFile));
        }
        if (fs.existsSync(path.join(backupDir, b.jsonBackupFile))) {
          fs.unlinkSync(path.join(backupDir, b.jsonBackupFile));
        }
        if (fs.existsSync(path.join(backupDir, b.metadataFile))) {
          fs.unlinkSync(path.join(backupDir, b.metadataFile));
        }
        b.status = "ARCHIVED";
        console.log(`  🗑️ Purged old backup: ${b.timestampId}`);
      }
      fs.writeFileSync(indexPath, JSON.stringify(backupIndex, null, 2));
    } else {
      console.log("\n🔒 SAFE RETENTION POLICY: No old backups were automatically deleted.");
      console.log("To clean up backups older than the latest 7, run:");
      console.log("  npx tsx scripts/db-backup.ts --confirm-delete");
    }
  }

  // 5. Hostinger SFTP Remote Backup Upload (If Configured)
  const filesToUpload = [
    compressedSqlPath || (pgDumpSuccess ? sqlBackupPath : null),
    jsonBackupPath,
    metaPath,
    indexPath,
  ].filter((f): f is string => Boolean(f));

  await uploadBackupToHostingerSftp(filesToUpload);

  console.log("=======================================================");
  console.log("  🎉 BACKUP OPERATION COMPLETE");
  console.log("=======================================================");
  console.log(`Metadata File: ${metaPath}`);
  console.log("Row Counts:");
  console.dir(rowCounts, { depth: null });

  return metadata;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const confirmDeleteOld = args.includes("--confirm-delete");

  createDatabaseBackup({ confirmDeleteOld })
    .catch((e) => {
      console.error("❌ Backup process failed:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
