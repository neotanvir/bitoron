-- CreateEnum
CREATE TYPE "OrderDepositProofStatus" AS ENUM ('NOT_REQUIRED', 'PENDING_SUBMISSION', 'SUBMITTED', 'VERIFIED', 'REJECTED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "depositProofNote" TEXT,
ADD COLUMN     "depositProofRemarks" TEXT,
ADD COLUMN     "depositProofStatus" "OrderDepositProofStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN     "depositProofSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "depositProofUrl" TEXT,
ADD COLUMN     "depositProofVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "depositProofVerifiedBy" TEXT;
