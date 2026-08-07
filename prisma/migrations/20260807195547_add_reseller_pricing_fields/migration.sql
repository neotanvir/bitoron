-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "isAvailableForCustomers" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isAvailableForResellers" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "resellerPrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "resellerPrice" DECIMAL(12,2);
