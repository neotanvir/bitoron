import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

const repository = new PrismaSystemSettingRepository();

// ---------------------------------------------------------------------------
// Homepage section metadata (BTR-011 Phase A)
//
// Single database-backed source of truth for homepage section visibility,
// order, and heading overrides. Previously this lived only in the client-side
// mock store (localStorage "bitoron.admin.v5") and the storefront ignored it.
//
// Defaults below reproduce the storefront EXACTLY as it rendered before this
// key existed: with no SystemSetting row, the homepage is byte-identical.
// ---------------------------------------------------------------------------

export interface HomepageSectionConfigEntry {
  enabled: boolean;
  position: number;
  /** Optional storefront heading override. Absent = component default. */
  title?: string;
  /** Optional storefront subheading override. Absent = component default. */
  subtitle?: string;
}

export interface HomepageSectionConfig {
  sections: Record<string, HomepageSectionConfigEntry>;
}

export type HomepageSectionGroupId = "top" | "rails" | "below";

export interface HomepageSectionDefinition {
  id: string;
  label: string;
  group: HomepageSectionGroupId;
  position: number;
  /** Storefront renders a customizable heading/subheading. */
  supportsTitle: boolean;
  /** false = no frontend renderer exists yet; visibility is stored but inert. */
  renderable: boolean;
}

/**
 * Canonical homepage sections, in default (pre-BTR-011) storefront order.
 * The six `renderable: false` sections exist in the admin CMS seed but have
 * no storefront component — they stay listed with a badge until built.
 */
export const HOMEPAGE_SECTION_DEFINITIONS: HomepageSectionDefinition[] = [
  { id: "sec_hero",                label: "Header Slider",       group: "top",   position: 0,  supportsTitle: false, renderable: true },
  { id: "sec_featured_categories", label: "Top Categories",      group: "top",   position: 1,  supportsTitle: true,  renderable: true },
  { id: "sec_trending",            label: "Trending Products",   group: "rails", position: 2,  supportsTitle: true,  renderable: true },
  { id: "sec_new_arrivals",        label: "New Arrival",         group: "rails", position: 3,  supportsTitle: true,  renderable: true },
  { id: "sec_featured_products",   label: "Featured Products",   group: "rails", position: 4,  supportsTitle: true,  renderable: true },
  { id: "sec_promo_banners",       label: "Promotional Banners", group: "rails", position: 5,  supportsTitle: false, renderable: true },
  { id: "sec_best_sellers",        label: "Best Selling",        group: "rails", position: 6,  supportsTitle: true,  renderable: true },
  { id: "sec_feature_strip",       label: "Feature Strip",       group: "below", position: 7,  supportsTitle: false, renderable: true },
  { id: "sec_stats",               label: "Statistics",          group: "below", position: 8,  supportsTitle: false, renderable: true },
  { id: "sec_how_it_works",        label: "How It Works",        group: "below", position: 9,  supportsTitle: true,  renderable: true },
  { id: "sec_testimonials",        label: "Testimonials",        group: "below", position: 10, supportsTitle: true,  renderable: true },
  { id: "sec_cta",                 label: "CTA Banner",          group: "below", position: 11, supportsTitle: false, renderable: true },
  { id: "sec_trust_badges",        label: "Trust Badges",        group: "below", position: 12, supportsTitle: false, renderable: true },
  // No frontend renderer yet — defaults mirror the original mock-store seed.
  { id: "sec_flash_sale",           label: "Flash Sale",           group: "below", position: 13, supportsTitle: false, renderable: false },
  { id: "sec_featured_collections", label: "Featured Collections", group: "below", position: 14, supportsTitle: false, renderable: false },
  { id: "sec_brand_showcase",       label: "Brand Showcase",       group: "below", position: 15, supportsTitle: false, renderable: false },
  { id: "sec_promo_blocks",         label: "Promotional Blocks",   group: "below", position: 16, supportsTitle: false, renderable: false },
  { id: "sec_newsletter",           label: "Newsletter",           group: "below", position: 17, supportsTitle: false, renderable: false },
  { id: "sec_faq",                  label: "FAQ",                  group: "below", position: 18, supportsTitle: false, renderable: false },
];

const DEFAULT_ENABLED: Record<string, boolean> = {
  sec_flash_sale: true,
  sec_featured_collections: false,
  sec_brand_showcase: true,
  sec_promo_blocks: false,
  sec_newsletter: true,
  sec_faq: false,
};

function defaultEntry(definition: HomepageSectionDefinition): HomepageSectionConfigEntry {
  return {
    enabled: DEFAULT_ENABLED[definition.id] ?? true,
    position: definition.position,
  };
}

/** Read the stored row and merge it onto the defaults (unknown ids dropped). */
export async function getHomepageSectionConfig(): Promise<HomepageSectionConfig> {
  const setting = await repository.findByKey("homepage_section_config");
  const stored =
    setting &&
    typeof setting.value === "object" &&
    setting.value !== null &&
    Array.isArray((setting.value as HomepageSectionConfig).sections)
      ? ((setting.value as HomepageSectionConfig).sections as Record<string, unknown>)
      : {};

  const sections: Record<string, HomepageSectionConfigEntry> = {};
  for (const definition of HOMEPAGE_SECTION_DEFINITIONS) {
    const raw = stored[definition.id];
    const fallback = defaultEntry(definition);
    if (raw === null || typeof raw !== "object") {
      sections[definition.id] = fallback;
      continue;
    }
    const val = raw as Partial<HomepageSectionConfigEntry>;
    sections[definition.id] = {
      enabled: typeof val.enabled === "boolean" ? val.enabled : fallback.enabled,
      position:
        Number.isFinite(val.position) && typeof val.position === "number"
          ? val.position
          : fallback.position,
      title: typeof val.title === "string" && val.title.trim() ? val.title.trim() : undefined,
      subtitle:
        typeof val.subtitle === "string" && val.subtitle.trim() ? val.subtitle.trim() : undefined,
    };
  }
  return { sections };
}

/** Normalize and persist the full config map (all known sections required). */
export async function setHomepageSectionConfig(
  config: HomepageSectionConfig,
): Promise<HomepageSectionConfig> {
  const current = await getHomepageSectionConfig();
  const sections: Record<string, HomepageSectionConfigEntry> = {};

  for (const definition of HOMEPAGE_SECTION_DEFINITIONS) {
    const incoming = config.sections?.[definition.id];
    const base = incoming ?? current.sections[definition.id];
    const fallback = defaultEntry(definition);
    sections[definition.id] = {
      enabled: typeof base?.enabled === "boolean" ? base.enabled : fallback.enabled,
      position:
        Number.isFinite(base?.position) && typeof base?.position === "number"
          ? Math.max(0, Math.round(base.position))
          : fallback.position,
      title: typeof base?.title === "string" && base.title.trim() ? base.title.trim() : undefined,
      subtitle:
        typeof base?.subtitle === "string" && base.subtitle.trim()
          ? base.subtitle.trim()
          : undefined,
    };
  }

  await repository.setSetting(
    "homepage_section_config",
    { sections },
    "Homepage section visibility, order, and heading overrides",
  );
  return { sections };
}

export function getHomepageSectionDefinition(id: string): HomepageSectionDefinition | undefined {
  return HOMEPAGE_SECTION_DEFINITIONS.find((definition) => definition.id === id);
}

/** Definitions of one render group, ordered by (resolved) position. */
export function orderedGroupDefinitions(
  config: HomepageSectionConfig,
  group: HomepageSectionGroupId,
): HomepageSectionDefinition[] {
  return HOMEPAGE_SECTION_DEFINITIONS.filter((definition) => definition.group === group).sort(
    (a, b) =>
      (config.sections[a.id]?.position ?? a.position) - (config.sections[b.id]?.position ?? b.position),
  );
}

/** All definitions in global (resolved) order — for the admin list. */
export function orderedAllDefinitions(config: HomepageSectionConfig): HomepageSectionDefinition[] {
  return [...HOMEPAGE_SECTION_DEFINITIONS].sort(
    (a, b) =>
      (config.sections[a.id]?.position ?? a.position) - (config.sections[b.id]?.position ?? b.position),
  );
}
