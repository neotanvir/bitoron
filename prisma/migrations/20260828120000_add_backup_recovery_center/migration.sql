-- CreateEnum
CREATE TYPE "BackupType" AS ENUM ('MANUAL', 'PRE_RESTORE');

-- CreateEnum
CREATE TYPE "BackupStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "RestoreStatus" AS ENUM ('PENDING_CODE', 'CODE_VERIFIED', 'EMERGENCY_BACKUP_RUNNING', 'EMERGENCY_BACKUP_VERIFIED', 'RESTORING', 'POST_CHECKS', 'COMPLETED', 'FAILED', 'ABORTED', 'UNKNOWN_RECOVERY_REQUIRED');

-- CreateTable
CREATE TABLE "BackupRecord" (
    "id" TEXT NOT NULL,
    "timestampId" TEXT NOT NULL,
    "type" "BackupType" NOT NULL,
    "status" "BackupStatus" NOT NULL DEFAULT 'PENDING',
    "gitCommit" TEXT,
    "dbHost" TEXT,
    "projectRef" TEXT,
    "sqlBackupFile" TEXT,
    "compressedSqlBackupFile" TEXT,
    "jsonBackupFile" TEXT,
    "metadataFile" TEXT,
    "totalSizeKb" INTEGER,
    "rowCounts" JSONB,
    "sha256" TEXT,
    "sftpUploaded" BOOLEAN NOT NULL DEFAULT false,
    "sftpVerifiedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "verificationDetails" JSONB,
    "errorMessage" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BackupRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RestoreRequest" (
    "id" TEXT NOT NULL,
    "backupId" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "status" "RestoreStatus" NOT NULL DEFAULT 'PENDING_CODE',
    "codeHash" TEXT,
    "codeSalt" TEXT,
    "codeExpiresAt" TIMESTAMP(3),
    "codeAttempts" INTEGER NOT NULL DEFAULT 0,
    "codeConsumedAt" TIMESTAMP(3),
    "emergencyBackupId" TEXT,
    "healthChecks" JSONB,
    "failureReason" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RestoreRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BackupRecord_timestampId_key" ON "BackupRecord"("timestampId");

-- CreateIndex
CREATE INDEX "BackupRecord_type_idx" ON "BackupRecord"("type");

-- CreateIndex
CREATE INDEX "BackupRecord_status_idx" ON "BackupRecord"("status");

-- CreateIndex
CREATE INDEX "BackupRecord_createdAt_idx" ON "BackupRecord"("createdAt");

-- CreateIndex
CREATE INDEX "RestoreRequest_status_idx" ON "RestoreRequest"("status");

-- CreateIndex
CREATE INDEX "RestoreRequest_requestedBy_idx" ON "RestoreRequest"("requestedBy");

-- CreateIndex
CREATE INDEX "RestoreRequest_backupId_idx" ON "RestoreRequest"("backupId");
