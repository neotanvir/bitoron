import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * The reseller product page shows a per-product "coupon" pill generated as
 * `BITORON${product.id.slice(0,4)...}` (see PurchasePanel.tsx) purely for
 * display — it was never backed by a real Coupon row, so pasting it into the
 * real checkout CouponInput failed validation. This creates the one row for
 * `BITORONCMSG` (product cmsg5c5w7000150oxmgwfsl0s) that was reported broken,
 * without touching the wider per-product decorative-code pattern.
 *
 * Idempotent: upserts by unique `code`, safe to rerun.
 */
async function main() {
  const coupon = await prisma.coupon.upsert({
    where: { code: "BITORONCMSG" },
    update: {},
    create: {
      code: "BITORONCMSG",
      type: "PERCENTAGE",
      value: 10,
      maxDiscount: 200,
      isActive: true,
    },
  });

  console.log("Coupon ready:", {
    code: coupon.code,
    type: coupon.type,
    value: Number(coupon.value),
    maxDiscount: coupon.maxDiscount ? Number(coupon.maxDiscount) : null,
    isActive: coupon.isActive,
  });
}

main()
  .catch((error) => {
    console.error("FAILED:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
