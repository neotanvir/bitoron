"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/serverAuth";
import { AuditLogService } from "@/lib/services/AuditLogService";
import {
  getFeaturedCategoriesConfig,
  setFeaturedCategoriesConfig,
  type FeaturedCategoriesConfig,
} from "@/lib/homepage/featuredCategoriesSettings";
import { normalizeCategoryCount } from "@/lib/homepage/categoryCount";
import { prisma } from "@/lib/prisma";

export async function getAdminFeaturedCategoriesConfigAction(): Promise<
  { success: true; config: FeaturedCategoriesConfig } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const config = await getFeaturedCategoriesConfig();
    return { success: true, config };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load featured categories config.";
    return { success: false, error: message };
  }
}

export async function updateFeaturedCategoriesConfigAction(
  input: FeaturedCategoriesConfig,
): Promise<{ success: true; config: FeaturedCategoriesConfig } | { success: false; error: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const itemCount = normalizeCategoryCount(input.itemCount);

    // Requirement: Category selection count MUST match configured itemCount (4-12)
    if (!Array.isArray(input.categoryIds) || input.categoryIds.length !== itemCount) {
      return {
        success: false,
        error: `Please select exactly ${itemCount} categories for the homepage (currently selected: ${
          Array.isArray(input.categoryIds) ? input.categoryIds.length : 0
        }).`,
      };
    }

    // Verify all selected category IDs exist and are active
    const validCount = await prisma.category.count({
      where: {
        id: { in: input.categoryIds },
        deletedAt: null,
      },
    });

    if (validCount !== itemCount) {
      return {
        success: false,
        error: "One or more selected categories are invalid or deleted. Please select valid active categories.",
      };
    }

    const savedConfig = await setFeaturedCategoriesConfig({
      title: input.title.trim() || "Top Categories",
      subtitle: input.subtitle?.trim() || undefined,
      enabled: Boolean(input.enabled),
      itemCount,
      categoryIds: input.categoryIds,
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "HOMEPAGE_FEATURED_CATEGORIES_UPDATED",
      targetType: "SystemSetting",
      targetId: "homepage_sec_featured_categories",
      remarks: `Updated featured categories (${itemCount} items): [${input.categoryIds.join(", ")}]`,
    });

    revalidatePath("/");
    revalidatePath("/admin/homepage");
    revalidatePath("/admin/homepage/sec_featured_categories");

    return { success: true, config: savedConfig };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update featured categories.";
    return { success: false, error: message };
  }
}
