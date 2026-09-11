-- CreateEnum
CREATE TYPE "HomepageSectionSlot" AS ENUM ('TRENDING', 'FEATURED', 'BEST_SELLING');

-- CreateTable
CREATE TABLE "HomepageProductPlacement" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "section" "HomepageSectionSlot" NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomepageProductPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HomepageProductPlacement_section_priority_idx" ON "HomepageProductPlacement"("section", "priority");

-- CreateIndex
CREATE INDEX "HomepageProductPlacement_productId_idx" ON "HomepageProductPlacement"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "HomepageProductPlacement_section_productId_key" ON "HomepageProductPlacement"("section", "productId");

-- AddForeignKey
ALTER TABLE "HomepageProductPlacement" ADD CONSTRAINT "HomepageProductPlacement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

