-- CreateEnum
CREATE TYPE "MediaFolderType" AS ENUM ('PRODUCT');

-- CreateTable
CREATE TABLE "MediaFolder" (
    "id" TEXT NOT NULL,
    "type" "MediaFolderType" NOT NULL DEFAULT 'PRODUCT',
    "productId" TEXT,
    "displayName" TEXT NOT NULL,
    "cloudinaryFolder" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaFolder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MediaFolder_productId_key" ON "MediaFolder"("productId");

-- CreateIndex
CREATE INDEX "MediaFolder_cloudinaryFolder_idx" ON "MediaFolder"("cloudinaryFolder");

-- AddForeignKey
ALTER TABLE "MediaFolder" ADD CONSTRAINT "MediaFolder_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

