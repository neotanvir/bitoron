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
import {
  getHomepageSectionConfig,
  setHomepageSectionConfig,
  type HomepageSectionConfig,
} from "@/lib/homepage/sectionConfigSettings";
import { prisma } from "@/lib/prisma";

export async function getAdminHomepageSectionConfigAction(): Promise<
  { success: true; config: HomepageSectionConfig } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const config = await getHomepageSectionConfig();
    return { success: true, config };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load homepage section config.";
    return { success: false, error: message };
  }
}

export async function updateHomepageSectionConfigAction(
  input: HomepageSectionConfig,
): Promise<{ success: true; config: HomepageSectionConfig } | { success: false; error: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const saved = await setHomepageSectionConfig(input);

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "HOMEPAGE_SECTION_CONFIG_UPDATED",
      targetType: "SystemSetting",
      targetId: "homepage_section_config",
      remarks: `Updated homepage section config (${saved ? Object.keys(saved.sections).length : 0} sections)`,
    });

    revalidatePath("/");
    revalidatePath("/admin/homepage");

    return { success: true, config: saved };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update homepage section config.";
    return { success: false, error: message };
  }
}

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

// ---------------------------------------------------------------------------
// Header / Hero Slider Actions
// ---------------------------------------------------------------------------
export async function getAdminHeroSlidesAction(): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").HeroSlidesConfig } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { getHeroSlidesConfig } = await import("@/lib/homepage/cmsSettings");
    const config = await getHeroSlidesConfig();
    return { success: true, config };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load hero slides config.";
    return { success: false, error: message };
  }
}

export async function updateAdminHeroSlidesAction(
  config: import("@/lib/homepage/cmsSettings").HeroSlidesConfig,
): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").HeroSlidesConfig } | { success: false; error: string }
> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { setHeroSlidesConfig } = await import("@/lib/homepage/cmsSettings");

    const saved = await setHeroSlidesConfig(config);

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "HOMEPAGE_HERO_SLIDES_UPDATED",
      targetType: "SystemSetting",
      targetId: "homepage_hero_slides",
      remarks: `Updated ${saved.slides.length} hero slider slides`,
    });

    revalidatePath("/");
    revalidatePath("/admin/homepage");

    return { success: true, config: saved };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update hero slides.";
    return { success: false, error: message };
  }
}

// ---------------------------------------------------------------------------
// Promo Banners Actions
// ---------------------------------------------------------------------------
export async function getAdminPromoBannersAction(): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").PromoBannersConfig } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { getPromoBannersConfig } = await import("@/lib/homepage/cmsSettings");
    const config = await getPromoBannersConfig();
    return { success: true, config };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load promo banners config.";
    return { success: false, error: message };
  }
}

export async function updateAdminPromoBannersAction(
  config: import("@/lib/homepage/cmsSettings").PromoBannersConfig,
): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").PromoBannersConfig } | { success: false; error: string }
> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { setPromoBannersConfig } = await import("@/lib/homepage/cmsSettings");

    const saved = await setPromoBannersConfig(config);

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "HOMEPAGE_PROMO_BANNERS_UPDATED",
      targetType: "SystemSetting",
      targetId: "homepage_promo_banners",
      remarks: `Updated ${saved.banners.length} promotional banners`,
    });

    revalidatePath("/");
    revalidatePath("/admin/homepage");

    return { success: true, config: saved };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update promo banners.";
    return { success: false, error: message };
  }
}

// ---------------------------------------------------------------------------
// Homepage Stats Actions
// ---------------------------------------------------------------------------
export async function getAdminHomepageStatsAction(): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").HomepageStatsConfig } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { getHomepageStatsConfig } = await import("@/lib/homepage/cmsSettings");
    const config = await getHomepageStatsConfig();
    return { success: true, config };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load homepage stats config.";
    return { success: false, error: message };
  }
}

export async function updateAdminHomepageStatsAction(
  config: import("@/lib/homepage/cmsSettings").HomepageStatsConfig,
): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").HomepageStatsConfig } | { success: false; error: string }
> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { setHomepageStatsConfig } = await import("@/lib/homepage/cmsSettings");

    const saved = await setHomepageStatsConfig(config);

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "HOMEPAGE_STATS_UPDATED",
      targetType: "SystemSetting",
      targetId: "homepage_statistics",
      remarks: `Updated ${saved.stats.length} homepage statistics`,
    });

    revalidatePath("/");
    revalidatePath("/admin/homepage");

    return { success: true, config: saved };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update homepage stats.";
    return { success: false, error: message };
  }
}

// ---------------------------------------------------------------------------
// Testimonials Actions
// ---------------------------------------------------------------------------
export async function getAdminTestimonialsAction(): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").TestimonialsConfig } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { getTestimonialsConfig } = await import("@/lib/homepage/cmsSettings");
    const config = await getTestimonialsConfig();
    return { success: true, config };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load testimonials config.";
    return { success: false, error: message };
  }
}

export async function updateAdminTestimonialsAction(
  config: import("@/lib/homepage/cmsSettings").TestimonialsConfig,
): Promise<
  { success: true; config: import("@/lib/homepage/cmsSettings").TestimonialsConfig } | { success: false; error: string }
> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { setTestimonialsConfig } = await import("@/lib/homepage/cmsSettings");

    const saved = await setTestimonialsConfig(config);

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "HOMEPAGE_TESTIMONIALS_UPDATED",
      targetType: "SystemSetting",
      targetId: "homepage_testimonials",
      remarks: `Updated ${saved.testimonials.length} testimonials`,
    });

    revalidatePath("/");
    revalidatePath("/admin/homepage");

    return { success: true, config: saved };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update testimonials.";
    return { success: false, error: message };
  }
}
