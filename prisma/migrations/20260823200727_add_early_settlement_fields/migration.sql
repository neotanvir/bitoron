-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'WITHDRAWAL_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'WITHDRAWAL_REJECTED';

-- AlterTable
ALTER TABLE "WalletTransaction" ADD COLUMN     "withdrawalRequestId" TEXT;

-- AlterTable
ALTER TABLE "WithdrawalRequest" ADD COLUMN     "isEarlySettlement" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "WalletTransaction_withdrawalRequestId_idx" ON "WalletTransaction"("withdrawalRequestId");

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_withdrawalRequestId_fkey" FOREIGN KEY ("withdrawalRequestId") REFERENCES "WithdrawalRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
