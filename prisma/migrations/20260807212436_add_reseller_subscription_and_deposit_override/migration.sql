-- AlterTable
ALTER TABLE "Reseller" ADD COLUMN     "securityDepositOverride" DECIMAL(12,2),
ADD COLUMN     "subscriptionFee" DECIMAL(12,2),
ADD COLUMN     "subscriptionPaymentDate" TIMESTAMP(3),
ADD COLUMN     "subscriptionPaymentMethod" TEXT,
ADD COLUMN     "subscriptionPaymentReference" TEXT,
ADD COLUMN     "subscriptionPaymentStatus" TEXT DEFAULT 'UNPAID',
ADD COLUMN     "subscriptionPlan" TEXT;
