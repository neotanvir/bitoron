import type { PrismaClient } from "@prisma/client";

/**
 * Idempotent RBAC seed: the 5 canonical roles, the curated Phase 2C-A
 * permission keys, and their role grants. Upserts only — safe to run
 * repeatedly against a live database (`npx tsx prisma/seedRbac.ts`) without
 * touching the sample product/order data `prisma/seed.ts` also creates.
 *
 * `role.assign` is the only permission wired into a real guard
 * (`changeUserRoleAction`/`getRoleAssignableUsersAction`), held by
 * `SUPER_ADMIN` and `ADMIN` (Phase 2C-B) — the action itself still carves
 * out `SUPER_ADMIN` so only a `SUPER_ADMIN` caller can grant it or touch a
 * user who already holds it. The other 5 permission keys are seeded now so
 * the Phase 2C.3 maker-checker/SoD work can adopt them later without another
 * seed migration — they are not enforced anywhere yet.
 */
export async function seedRolesAndPermissions(prisma: PrismaClient) {
  const roleDefs = [
    { name: "SUPER_ADMIN", description: "Super Administrator with full system control" },
    { name: "ADMIN", description: "Administrator for product, order, and reseller operations" },
    { name: "MANAGER", description: "Operations staff — read-only admin access, no financial authority" },
    { name: "RESELLER", description: "Authenticated Reseller with profit margin access" },
    { name: "CUSTOMER", description: "Retail Customer" },
  ] as const;

  const roles: Record<string, { id: string }> = {};
  for (const def of roleDefs) {
    roles[def.name] = await prisma.role.upsert({
      where: { name: def.name },
      update: { description: def.description },
      create: { name: def.name, description: def.description },
    });
  }

  const permissionDefs = [
    { key: "role.assign", description: "Grant, change, or revoke a user's role" },
    { key: "withdrawal.approve", description: "Approve or reject a reseller withdrawal request" },
    { key: "refund.issue", description: "Issue an order refund" },
    { key: "wallet.adjust", description: "Manually credit or debit a reseller wallet" },
    { key: "pricing.update", description: "Edit product price, cost, MSP, or reseller price" },
    { key: "settings.financial.update", description: "Edit platform financial settings" },
    // Departmental Manager Permissions
    { key: "order.manage", description: "Order Manager: View orders, update status, and manage fulfillment" },
    { key: "product.manage", description: "Product Manager: Product CRUD, categories, and inventory management" },
    { key: "finance.view", description: "Finance Manager: View wallets, withdrawal requests, and sales reports" },
    { key: "support.manage", description: "Support Manager: Manage customer accounts, reviews, and inquiries" },
  ] as const;

  const permissions: Record<string, { id: string }> = {};
  for (const def of permissionDefs) {
    permissions[def.key] = await prisma.permission.upsert({
      where: { key: def.key },
      update: { description: def.description },
      create: { key: def.key, description: def.description },
    });
  }

  // role.assign -> SUPER_ADMIN and ADMIN
  await grant(prisma, roles.SUPER_ADMIN.id, permissions["role.assign"].id);
  await grant(prisma, roles.ADMIN.id, permissions["role.assign"].id);

  // Departmental Manager keys -> MANAGER, ADMIN, and SUPER_ADMIN
  const managerKeys = [
    "order.manage",
    "product.manage",
    "finance.view",
    "support.manage",
  ] as const;
  for (const key of managerKeys) {
    await grant(prisma, roles.MANAGER.id, permissions[key].id);
    await grant(prisma, roles.ADMIN.id, permissions[key].id);
    await grant(prisma, roles.SUPER_ADMIN.id, permissions[key].id);
  }

  // Reserved/Admin keys -> ADMIN + SUPER_ADMIN
  const reservedKeys = [
    "withdrawal.approve",
    "refund.issue",
    "wallet.adjust",
    "pricing.update",
    "settings.financial.update",
  ] as const;
  for (const key of reservedKeys) {
    await grant(prisma, roles.ADMIN.id, permissions[key].id);
    await grant(prisma, roles.SUPER_ADMIN.id, permissions[key].id);
  }

  return { roles, permissions };
}

async function grant(prisma: PrismaClient, roleId: string, permissionId: string) {
  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId, permissionId } },
    update: {},
    create: { roleId, permissionId },
  });
}

// Allow standalone execution: `npx tsx prisma/seedRbac.ts`
if (require.main === module) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  seedRolesAndPermissions(prisma)
    .then(() => {
      console.log("RBAC roles and permissions seeded.");
    })
    .catch((e: unknown) => {
      console.error("RBAC seed error:", e);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
