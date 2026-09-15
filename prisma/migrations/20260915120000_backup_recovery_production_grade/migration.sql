-- Backup & Recovery Center — production-grade lifecycle (additive only).
-- No existing column is altered or dropped; no existing row is modified.
-- ALTER TYPE ... ADD VALUE is safe on PostgreSQL 12+ as long as the new
-- values are not used in the same transaction (they are not).

-- AlterEnum
ALTER TYPE "BackupType" ADD VALUE 'SCHEDULED';

-- AlterEnum
ALTER TYPE "BackupStatus" ADD VALUE 'CREATED';
ALTER TYPE "BackupStatus" ADD VALUE 'VERIFYING';
ALTER TYPE "BackupStatus" ADD VALUE 'VERIFIED';
ALTER TYPE "BackupStatus" ADD VALUE 'RECOVERABLE';
ALTER TYPE "BackupStatus" ADD VALUE 'RESTORE_TESTED';

-- AlterEnum
ALTER TYPE "RestoreStatus" ADD VALUE 'EXECUTION_CLAIMED';
ALTER TYPE "RestoreStatus" ADD VALUE 'EXPIRED';
ALTER TYPE "RestoreStatus" ADD VALUE 'RESTORED_HEALTH_CHECK_FAILED';

-- CreateEnum
CREATE TYPE "OffsiteStatus" AS ENUM ('NOT_CONFIGURED', 'DISABLED', 'PENDING', 'UPLOADED_VERIFIED', 'FAILED');

-- AlterTable
ALTER TABLE "BackupRecord" ADD COLUMN     "artifactFile" TEXT,
ADD COLUMN     "artifactSizeBytes" INTEGER,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "failureStage" TEXT,
ADD COLUMN     "formatVersion" INTEGER,
ADD COLUMN     "localDeletedAt" TIMESTAMP(3),
ADD COLUMN     "manifestFile" TEXT,
ADD COLUMN     "migrationCount" INTEGER,
ADD COLUMN     "migrationsHead" TEXT,
ADD COLUMN     "offsiteError" TEXT,
ADD COLUMN     "offsiteRemotePath" TEXT,
ADD COLUMN     "offsiteStatus" "OffsiteStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
ADD COLUMN     "recoverableAt" TIMESTAMP(3),
ADD COLUMN     "restoreTestDetails" JSONB,
ADD COLUMN     "restoreTestedAt" TIMESTAMP(3),
ADD COLUMN     "retentionNote" TEXT,
ADD COLUMN     "schemaFingerprint" TEXT,
ADD COLUMN     "startedAt" TIMESTAMP(3),
ADD COLUMN     "tableCount" INTEGER,
ADD COLUMN     "totalRows" INTEGER;

-- AlterTable
ALTER TABLE "RestoreRequest" ADD COLUMN     "authorizedUntil" TIMESTAMP(3),
ADD COLUMN     "claimedAt" TIMESTAMP(3),
ADD COLUMN     "codeSendCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "executionLeaseUntil" TIMESTAMP(3),
ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "failureStage" TEXT,
ADD COLUMN     "heartbeatAt" TIMESTAMP(3),
ADD COLUMN     "lastCodeSentAt" TIMESTAMP(3),
ADD COLUMN     "operation" TEXT NOT NULL DEFAULT 'RESTORE_APPLICATION_DATA',
ADD COLUMN     "restoreCommittedAt" TIMESTAMP(3),
ADD COLUMN     "sessionBinding" TEXT;

-- CreateTable
CREATE TABLE "BackupJobLock" (
    "key" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "acquiredAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "heartbeatAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BackupJobLock_pkey" PRIMARY KEY ("key")
);
