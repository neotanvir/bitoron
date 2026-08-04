import { PrismaClient, ProductStatus } from "@prisma/client";
import { catalogBrands } from "../src/data/catalog/brands";
import { catalogCategories } from "../src/data/catalog/categories";
import { catalogProducts, imagePathsFor } from "../src/data/catalog/index";
import { getContent } from "../src/data/productDetailContent";

const prisma = new PrismaClient();

async function migrateCatalogData() {
  console.log("==========================================================================");
  console.log("   BITORON.BD: PRODUCTION CATALOG DATA MIGRATION SCRIPT");
  console.log("==========================================================================\n");

  const stats = {
    categoriesCreated: 0,
    categoriesUpdated: 0,
    brandsCreated: 0,
    brandsUpdated: 0,
    productsCreated: 0,
    productsUpdated: 0,
    variantsCreated: 0,
    variantsUpdated: 0,
    inventoryCreated: 0,
    inventoryUpdated: 0,
    imagesMigrated: 0,
    skippedRecords: [] as string[],
  };

  try {
    // 1. Migrate Categories
    console.log("1. Migrating Categories...");
    const categoryMap = new Map<string, string>();

    for (const catSeed of catalogCategories) {
      const imageUrl = `/categories/${catSeed.slug}.svg`;

      const category = await prisma.category.upsert({
        where: { slug: catSeed.slug },
        update: {
          name: catSeed.name,
          description: catSeed.description,
          imageUrl,
          position: catSeed.position,
          deletedAt: null,
        },
        create: {
          name: catSeed.name,
          slug: catSeed.slug,
          description: catSeed.description,
          imageUrl,
          position: catSeed.position,
        },
      });

      categoryMap.set(catSeed.id, category.id);
      categoryMap.set(catSeed.slug, category.id);

      const wasRecentlyCreated = category.createdAt.getTime() === category.updatedAt.getTime();
      if (wasRecentlyCreated) {
        stats.categoriesCreated++;
      } else {
        stats.categoriesUpdated++;
      }
    }
    console.log(`   ✓ ${categoryMap.size / 2} categories processed.`);

    // 2. Migrate Brands
    console.log("\n2. Migrating Brands...");
    const brandMap = new Map<string, string>();

    for (const brandSeed of catalogBrands) {
      const logoUrl = `/brands/${brandSeed.slug}.png`;

      const brand = await prisma.brand.upsert({
        where: { slug: brandSeed.slug },
        update: {
          name: brandSeed.name,
          description: brandSeed.description,
          logoUrl,
          deletedAt: null,
        },
        create: {
          name: brandSeed.name,
          slug: brandSeed.slug,
          description: brandSeed.description,
          logoUrl,
        },
      });

      brandMap.set(brandSeed.id, brand.id);
      brandMap.set(brandSeed.slug, brand.id);

      const wasRecentlyCreated = brand.createdAt.getTime() === brand.updatedAt.getTime();
      if (wasRecentlyCreated) {
        stats.brandsCreated++;
      } else {
        stats.brandsUpdated++;
      }
    }
    console.log(`   ✓ ${brandMap.size / 2} brands processed.`);

    // 3. Migrate Products, Variants, Inventory & Product Images
    console.log("\n3. Migrating Products, Variants, Inventory & Images...");

    for (const pSeed of catalogProducts) {
      const dbCategoryId = categoryMap.get(pSeed.categoryId);
      if (!dbCategoryId) {
        stats.skippedRecords.push(`Product '${pSeed.id}' skipped: Category '${pSeed.categoryId}' not found.`);
        continue;
      }

      const dbBrandId = categoryMap.get(pSeed.brandId) ?? brandMap.get(pSeed.brandId) ?? null;

      // Extract description from pitch & reseller content
      const detailContent = getContent(pSeed.id);
      const fbCaption = detailContent.reseller?.facebookCaption;
      const fullDescription = fbCaption
        ? `${pSeed.pitch}\n\n${fbCaption}`.trim()
        : (pSeed.pitch || pSeed.name);

      const statusEnum = (pSeed.status ?? "ACTIVE") as ProductStatus;

      // Upsert Product
      const product = await prisma.product.upsert({
        where: { slug: pSeed.id },
        update: {
          name: pSeed.name,
          description: fullDescription,
          brandId: dbBrandId,
          categoryId: dbCategoryId,
          status: statusEnum,
          price: pSeed.price,
          compareAtPrice: pSeed.originalPrice > pSeed.price ? pSeed.originalPrice : null,
          cost: pSeed.cost,
          basePrice: pSeed.cost,
          minSellingPrice: pSeed.price,
          ratingAverage: pSeed.rating,
          ratingCount: pSeed.reviewCount,
          deletedAt: null,
        },
        create: {
          id: pSeed.id,
          name: pSeed.name,
          slug: pSeed.id,
          description: fullDescription,
          brandId: dbBrandId,
          categoryId: dbCategoryId,
          status: statusEnum,
          price: pSeed.price,
          compareAtPrice: pSeed.originalPrice > pSeed.price ? pSeed.originalPrice : null,
          cost: pSeed.cost,
          basePrice: pSeed.cost,
          minSellingPrice: pSeed.price,
          ratingAverage: pSeed.rating,
          ratingCount: pSeed.reviewCount,
        },
      });

      const wasRecentlyCreated = product.createdAt.getTime() === product.updatedAt.getTime();
      if (wasRecentlyCreated) {
        stats.productsCreated++;
      } else {
        stats.productsUpdated++;
      }

      // Upsert Product Variant
      const variantSku = pSeed.sku || `SKU_${pSeed.id.toUpperCase().replace(/-/g, "_")}`;
      const variant = await prisma.productVariant.upsert({
        where: { sku: variantSku },
        update: {
          name: "Standard Option",
          price: pSeed.price,
          compareAtPrice: pSeed.originalPrice > pSeed.price ? pSeed.originalPrice : null,
          cost: pSeed.cost,
          attributes: { default: true },
        },
        create: {
          id: `var_${pSeed.id}`,
          productId: product.id,
          sku: variantSku,
          name: "Standard Option",
          price: pSeed.price,
          compareAtPrice: pSeed.originalPrice > pSeed.price ? pSeed.originalPrice : null,
          cost: pSeed.cost,
          attributes: { default: true },
        },
      });

      const variantWasCreated = variant.createdAt.getTime() === variant.updatedAt.getTime();
      if (variantWasCreated) {
        stats.variantsCreated++;
      } else {
        stats.variantsUpdated++;
      }

      // Upsert Inventory for Variant
      const inventory = await prisma.inventory.upsert({
        where: { variantId: variant.id },
        update: {
          quantity: pSeed.stock ?? 50,
          reorderLevel: 10,
        },
        create: {
          variantId: variant.id,
          quantity: pSeed.stock ?? 50,
          reserved: 0,
          reorderLevel: 10,
        },
      });

      const invWasCreated = inventory.createdAt.getTime() === inventory.updatedAt.getTime();
      if (invWasCreated) {
        stats.inventoryCreated++;
      } else {
        stats.inventoryUpdated++;
      }

      // Upsert Product Images
      const images = imagePathsFor(pSeed);
      await prisma.productImage.deleteMany({
        where: { productId: product.id },
      });

      for (let i = 0; i < images.length; i++) {
        await prisma.productImage.create({
          data: {
            productId: product.id,
            url: images[i],
            alt: `${product.name} - view ${i + 1}`,
            position: i + 1,
          },
        });
        stats.imagesMigrated++;
      }
    }

    console.log("\n==========================================================================");
    console.log("   ✅ CATALOG MIGRATION COMPLETE! SUMMARY STATISTICS:");
    console.log("==========================================================================");
    console.log(` - Categories Processed : ${stats.categoriesCreated + stats.categoriesUpdated} (${stats.categoriesCreated} created, ${stats.categoriesUpdated} updated)`);
    console.log(` - Brands Processed     : ${stats.brandsCreated + stats.brandsUpdated} (${stats.brandsCreated} created, ${stats.brandsUpdated} updated)`);
    console.log(` - Products Processed   : ${stats.productsCreated + stats.productsUpdated} (${stats.productsCreated} created, ${stats.productsUpdated} updated)`);
    console.log(` - Variants Processed   : ${stats.variantsCreated + stats.variantsUpdated} (${stats.variantsCreated} created, ${stats.variantsUpdated} updated)`);
    console.log(` - Inventory Records    : ${stats.inventoryCreated + stats.inventoryUpdated} (${stats.inventoryCreated} created, ${stats.inventoryUpdated} updated)`);
    console.log(` - Images Migrated      : ${stats.imagesMigrated}`);
    console.log(` - Skipped Records      : ${stats.skippedRecords.length}`);
    if (stats.skippedRecords.length > 0) {
      stats.skippedRecords.forEach((r) => console.log(`   ⚠️  ${r}`));
    }
    console.log("==========================================================================\n");
  } catch (error) {
    console.error("\n❌ CATALOG MIGRATION FAILED:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

migrateCatalogData();
