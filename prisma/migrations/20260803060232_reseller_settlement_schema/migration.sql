-- CreateEnum
CREATE TYPE "WalletTransactionStatus" AS ENUM ('HELD', 'PENDING', 'COMPLETED', 'RELEASED', 'CONSUMED', 'REVERSED');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('CREATED', 'HELD_SETTLEMENT', 'RELEASED', 'REVERSED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "courierReturnFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "handedToCourierAt" TIMESTAMP(3),
ADD COLUMN     "resellerProfit" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "lineProfit" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "unitProfit" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "basePrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "minSellingPrice" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "WalletTransaction" ADD COLUMN     "status" "WalletTransactionStatus" NOT NULL DEFAULT 'COMPLETED';

-- CreateTable
CREATE TABLE "CommissionRecord" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT,
    "resellerId" TEXT NOT NULL,
    "grossProfit" DECIMAL(12,2) NOT NULL,
    "platformFee" DECIMAL(12,2) NOT NULL,
    "netCommission" DECIMAL(12,2) NOT NULL,
    "status" "CommissionStatus" NOT NULL DEFAULT 'CREATED',
    "holdUntil" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    "reversedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommissionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CommissionRecord_orderId_idx" ON "CommissionRecord"("orderId");

-- CreateIndex
CREATE INDEX "CommissionRecord_resellerId_idx" ON "CommissionRecord"("resellerId");

-- CreateIndex
CREATE INDEX "CommissionRecord_status_idx" ON "CommissionRecord"("status");

-- AddForeignKey
ALTER TABLE "CommissionRecord" ADD CONSTRAINT "CommissionRecord_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommissionRecord" ADD CONSTRAINT "CommissionRecord_resellerId_fkey" FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id") ON DELETE CASCADE ON UPDATE CASCADE;
