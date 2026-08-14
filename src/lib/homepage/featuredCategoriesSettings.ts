import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";
import { prisma } from "@/lib/prisma";

const SETTING_KEY = "homepage_sec_featured_categories";
const repository = new PrismaSystemSettingRepository();

export interface FeaturedCategoriesConfig {
  title: string;
  subtitle?: string;
  enabled: boolean;
  itemCount: number; // Configured count (4 to 12, default 8)
  categoryIds: string[];
}

export interface FeaturedCategoryDisplayItem {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

export const DEFAULT_FEATURED_CATEGORIES_CONFIG: FeaturedCategoriesConfig = {
  title: "Top Categories",
  subtitle: "Explore our popular collections",
  enabled: true,
  itemCount: 8,
  categoryIds: [],
};

/**
 * Normalizes item count within valid range [4, 12].
 */
export function normalizeCategoryCount(count: unknown): number {
  const num = typeof count === "number" ? Math.round(count) : Number(count);
  if (Number.isFinite(num) && num >= 4 && num <= 12) {
    return num;
  }
  return 8;
}

/**
 * Reads the admin-configured Featured Categories setting from SystemSetting.
 */
export async function getFeaturedCategoriesConfig(): Promise<FeaturedCategoriesConfig> {
  const setting = await repository.findByKey(SETTING_KEY);
  if (!setting || !setting.value || typeof setting.value !== "object") {
    return DEFAULT_FEATURED_CATEGORIES_CONFIG;
  }
  const val = setting.value as Partial<FeaturedCategoriesConfig>;
  return {
    title: typeof val.title === "string" && val.title.trim() ? val.title.trim() : DEFAULT_FEATURED_CATEGORIES_CONFIG.title,
    subtitle: typeof val.subtitle === "string" ? val.subtitle.trim() : undefined,
    enabled: typeof val.enabled === "boolean" ? val.enabled : true,
    itemCount: normalizeCategoryCount(val.itemCount),
    categoryIds: Array.isArray(val.categoryIds) ? val.categoryIds : [],
  };
}

/**
 * Saves the admin-configured Featured Categories setting to SystemSetting.
 */
export async function setFeaturedCategoriesConfig(
  config: FeaturedCategoriesConfig,
): Promise<FeaturedCategoriesConfig> {
  const normalizedConfig: FeaturedCategoriesConfig = {
    title: config.title,
    subtitle: config.subtitle,
    enabled: config.enabled,
    itemCount: normalizeCategoryCount(config.itemCount),
    categoryIds: config.categoryIds,
  };
  await repository.setSetting(
    SETTING_KEY,
    normalizedConfig,
    `Homepage Featured Categories configuration (${normalizedConfig.itemCount} categories)`,
  );
  return normalizedConfig;
}

/**
 * Resolves exactly the configured number of active/non-deleted categories for homepage display:
 * 1. Uses the admin-configured categoryIds array (preserving exact order).
 * 2. Filters out any soft-deleted or non-existent categories.
 * 3. Pads remaining slots up to target count with available active categories ordered by position.
 */
export async function getFeaturedCategoriesForHomepage(): Promise<{
  title: string;
  enabled: boolean;
  itemCount: number;
  categories: FeaturedCategoryDisplayItem[];
}> {
  const config = await getFeaturedCategoriesConfig();
  if (!config.enabled) {
    return { title: config.title, enabled: false, itemCount: config.itemCount, categories: [] };
  }

  const targetCount = config.itemCount;

  const allActiveCategories = await prisma.category.findMany({
    where: { deletedAt: null },
    orderBy: { position: "asc" },
    select: { id: true, name: true, slug: true, imageUrl: true },
  });

  const categoryMap = new Map(allActiveCategories.map((c) => [c.id, c]));
  const selected: FeaturedCategoryDisplayItem[] = [];
  const usedIds = new Set<string>();

  // 1. Pick admin-configured categories in exact order
  for (const id of config.categoryIds) {
    if (selected.length >= targetCount) break;
    const cat = categoryMap.get(id);
    if (cat && !usedIds.has(cat.id)) {
      selected.push(cat);
      usedIds.add(cat.id);
    }
  }

  // 2. Automatically pad up to targetCount from next available categories ordered by position
  if (selected.length < targetCount) {
    for (const cat of allActiveCategories) {
      if (selected.length >= targetCount) break;
      if (!usedIds.has(cat.id)) {
        selected.push(cat);
        usedIds.add(cat.id);
      }
    }
  }

  return {
    title: config.title,
    enabled: config.enabled,
    itemCount: targetCount,
    categories: selected.slice(0, targetCount),
  };
}
