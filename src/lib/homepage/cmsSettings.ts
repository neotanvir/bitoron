import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

const repository = new PrismaSystemSettingRepository();

// ---------------------------------------------------------------------------
// Feature 1: Footer Contact Information
// ---------------------------------------------------------------------------
export interface SiteFooterContactInfo {
  phone: string;
  whatsapp?: string;
  email: string;
  address?: string;
}

export const DEFAULT_SITE_FOOTER_CONTACT_INFO: SiteFooterContactInfo = {
  phone: "+880 1700-000000",
  whatsapp: "+880 1700-000000",
  email: "support@bitoron.bd",
  address: "Dhaka, Bangladesh",
};

export async function getSiteFooterContactInfo(): Promise<SiteFooterContactInfo> {
  const setting = await repository.findByKey("site_footer_contact_info");
  if (!setting || !setting.value || typeof setting.value !== "object") {
    return DEFAULT_SITE_FOOTER_CONTACT_INFO;
  }
  const val = setting.value as Partial<SiteFooterContactInfo>;
  return {
    phone: typeof val.phone === "string" && val.phone.trim() ? val.phone.trim() : DEFAULT_SITE_FOOTER_CONTACT_INFO.phone,
    whatsapp: typeof val.whatsapp === "string" ? val.whatsapp.trim() : DEFAULT_SITE_FOOTER_CONTACT_INFO.whatsapp,
    email: typeof val.email === "string" && val.email.trim() ? val.email.trim() : DEFAULT_SITE_FOOTER_CONTACT_INFO.email,
    address: typeof val.address === "string" ? val.address.trim() : DEFAULT_SITE_FOOTER_CONTACT_INFO.address,
  };
}

export async function setSiteFooterContactInfo(
  info: SiteFooterContactInfo,
): Promise<SiteFooterContactInfo> {
  const normalized: SiteFooterContactInfo = {
    phone: info.phone.trim(),
    whatsapp: info.whatsapp?.trim() || undefined,
    email: info.email.trim(),
    address: info.address?.trim() || undefined,
  };
  await repository.setSetting(
    "site_footer_contact_info",
    normalized,
    "Site Footer Contact Information",
  );
  return normalized;
}

// ---------------------------------------------------------------------------
// Feature 1b: Site Identity (store name, tagline, logo URL)
// ---------------------------------------------------------------------------
export interface SiteIdentityInfo {
  storeName: string;
  tagline: string;
  logoUrl?: string;
}

export const DEFAULT_SITE_IDENTITY_INFO: SiteIdentityInfo = {
  storeName: "BITORON.BD",
  tagline: "Grow • Sell • Earn",
};

export async function getSiteIdentityInfo(): Promise<SiteIdentityInfo> {
  const setting = await repository.findByKey("site_identity_info");
  if (!setting || !setting.value || typeof setting.value !== "object") {
    return DEFAULT_SITE_IDENTITY_INFO;
  }
  const val = setting.value as Partial<SiteIdentityInfo>;
  return {
    storeName:
      typeof val.storeName === "string" && val.storeName.trim()
        ? val.storeName.trim()
        : DEFAULT_SITE_IDENTITY_INFO.storeName,
    tagline:
      typeof val.tagline === "string" && val.tagline.trim()
        ? val.tagline.trim()
        : DEFAULT_SITE_IDENTITY_INFO.tagline,
    logoUrl:
      typeof val.logoUrl === "string" && val.logoUrl.trim()
        ? val.logoUrl.trim()
        : undefined,
  };
}

export async function setSiteIdentityInfo(
  info: SiteIdentityInfo,
): Promise<SiteIdentityInfo> {
  const normalized: SiteIdentityInfo = {
    storeName: info.storeName.trim(),
    tagline: info.tagline.trim(),
    logoUrl: info.logoUrl?.trim() || undefined,
  };
  await repository.setSetting(
    "site_identity_info",
    normalized,
    "Site Identity Information",
  );
  return normalized;
}

// ---------------------------------------------------------------------------
// Feature 2A: Homepage Header / Hero Slider (Independent Key)
// ---------------------------------------------------------------------------
export interface HeroSlideItem {
  id: string;
  title?: string;
  desktopImageUrl: string;
  mobileImageUrl?: string;
  href?: string;
  enabled: boolean;
  position: number;
}

export interface HeroSlidesConfig {
  slides: HeroSlideItem[];
}

export const DEFAULT_HOMEPAGE_HERO_SLIDE: HeroSlideItem = {
  id: "default-hero-slide",
  title: "Next-Gen Tech & Lifestyle Essentials",
  desktopImageUrl: "/banners/hero-default-desktop.svg",
  mobileImageUrl: "/banners/hero-default-mobile.svg",
  href: "/products",
  enabled: true,
  position: 1,
};

export const DEFAULT_HERO_SLIDES_CONFIG: HeroSlidesConfig = {
  slides: [DEFAULT_HOMEPAGE_HERO_SLIDE],
};

export async function getHeroSlidesConfig(): Promise<HeroSlidesConfig> {
  const setting = await repository.findByKey("homepage_hero_slides");
  if (!setting || !setting.value || typeof setting.value !== "object") {
    return DEFAULT_HERO_SLIDES_CONFIG;
  }
  const val = setting.value as Partial<HeroSlidesConfig>;
  if (!Array.isArray(val.slides)) {
    return DEFAULT_HERO_SLIDES_CONFIG;
  }
  return {
    slides: val.slides.map((s, index) => ({
      id: typeof s.id === "string" ? s.id : `slide-${index + 1}`,
      title: typeof s.title === "string" ? s.title.trim() : undefined,
      desktopImageUrl: typeof s.desktopImageUrl === "string" ? s.desktopImageUrl.trim() : "",
      mobileImageUrl: typeof s.mobileImageUrl === "string" && s.mobileImageUrl.trim() ? s.mobileImageUrl.trim() : undefined,
      href: typeof s.href === "string" && s.href.trim() ? s.href.trim() : undefined,
      enabled: typeof s.enabled === "boolean" ? s.enabled : true,
      position: typeof s.position === "number" ? s.position : index + 1,
    })),
  };
}

export async function setHeroSlidesConfig(config: HeroSlidesConfig): Promise<HeroSlidesConfig> {
  await repository.setSetting(
    "homepage_hero_slides",
    config,
    "Homepage Header Slider Configuration",
  );
  return config;
}

// ---------------------------------------------------------------------------
// Feature 2B: Homepage Promotional Banners (Independent Key)
// ---------------------------------------------------------------------------
export interface PromoBannerItem {
  id: string;
  title?: string;
  desktopImageUrl: string;
  mobileImageUrl?: string;
  href?: string;
  enabled: boolean;
  position: number;
}

export interface PromoBannersConfig {
  banners: PromoBannerItem[];
}

export const DEFAULT_PROMO_BANNERS_CONFIG: PromoBannersConfig = {
  banners: [
    {
      id: "promo-1",
      title: "Electronics Super Sale",
      desktopImageUrl: "/banners/electronics-sale.svg",
      mobileImageUrl: "/banners/electronics-sale.svg",
      href: "/products?category=electronics",
      enabled: true,
      position: 1,
    },
    {
      id: "promo-2",
      title: "Beauty & Wellness Picks",
      desktopImageUrl: "/banners/beauty-offer.svg",
      mobileImageUrl: "/banners/beauty-offer.svg",
      href: "/products?category=beauty",
      enabled: true,
      position: 2,
    },
  ],
};

export async function getPromoBannersConfig(): Promise<PromoBannersConfig> {
  const setting = await repository.findByKey("homepage_promo_banners");
  if (!setting || !setting.value || typeof setting.value !== "object") {
    return DEFAULT_PROMO_BANNERS_CONFIG;
  }
  const val = setting.value as Partial<PromoBannersConfig>;
  if (!Array.isArray(val.banners)) {
    return DEFAULT_PROMO_BANNERS_CONFIG;
  }
  return {
    banners: val.banners.map((b, index) => ({
      id: typeof b.id === "string" ? b.id : `banner-${index + 1}`,
      title: typeof b.title === "string" ? b.title.trim() : undefined,
      desktopImageUrl: typeof b.desktopImageUrl === "string" ? b.desktopImageUrl.trim() : "",
      mobileImageUrl: typeof b.mobileImageUrl === "string" && b.mobileImageUrl.trim() ? b.mobileImageUrl.trim() : undefined,
      href: typeof b.href === "string" && b.href.trim() ? b.href.trim() : undefined,
      enabled: typeof b.enabled === "boolean" ? b.enabled : true,
      position: typeof b.position === "number" ? b.position : index + 1,
    })),
  };
}

export async function setPromoBannersConfig(config: PromoBannersConfig): Promise<PromoBannersConfig> {
  await repository.setSetting(
    "homepage_promo_banners",
    config,
    "Homepage Promotional Banners Configuration",
  );
  return config;
}

// ---------------------------------------------------------------------------
// Feature 3: Homepage Statistics
// ---------------------------------------------------------------------------
export interface HomepageStatItem {
  id: string;
  title: string;
  value: string;
  iconName?: string;
  enabled: boolean;
  position: number;
}

export interface HomepageStatsConfig {
  stats: HomepageStatItem[];
}

export const DEFAULT_HOMEPAGE_STATS_CONFIG: HomepageStatsConfig = {
  stats: [
    { id: "stat-1", title: "Active Resellers", value: "10,000+", iconName: "Users", enabled: true, position: 1 },
    { id: "stat-2", title: "Orders Delivered", value: "500,000+", iconName: "Package", enabled: true, position: 2 },
    { id: "stat-3", title: "Products", value: "5,000+", iconName: "ShoppingCart", enabled: true, position: 3 },
    { id: "stat-4", title: "Average Profit", value: "40%", iconName: "TrendingUp", enabled: true, position: 4 },
    { id: "stat-5", title: "Happy Resellers", value: "99%", iconName: "ShieldCheck", enabled: true, position: 5 },
  ],
};

export async function getHomepageStatsConfig(): Promise<HomepageStatsConfig> {
  const setting = await repository.findByKey("homepage_statistics");
  if (!setting || !setting.value || typeof setting.value !== "object") {
    return DEFAULT_HOMEPAGE_STATS_CONFIG;
  }
  const val = setting.value as Partial<HomepageStatsConfig>;
  if (!Array.isArray(val.stats)) {
    return DEFAULT_HOMEPAGE_STATS_CONFIG;
  }
  return {
    stats: val.stats.map((s, index) => ({
      id: typeof s.id === "string" ? s.id : `stat-${index + 1}`,
      title: typeof s.title === "string" ? s.title.trim() : "",
      value: typeof s.value === "string" ? s.value.trim() : "",
      iconName: typeof s.iconName === "string" ? s.iconName.trim() : "Users",
      enabled: typeof s.enabled === "boolean" ? s.enabled : true,
      position: typeof s.position === "number" ? s.position : index + 1,
    })),
  };
}

export async function setHomepageStatsConfig(config: HomepageStatsConfig): Promise<HomepageStatsConfig> {
  await repository.setSetting(
    "homepage_statistics",
    config,
    "Homepage Statistics Configuration",
  );
  return config;
}

// ---------------------------------------------------------------------------
// Feature 4: Testimonials
// ---------------------------------------------------------------------------
export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  quote: string;
  avatarUrl?: string;
  rating: number;
  sourceType?: string;
  verified: boolean;
  enabled: boolean;
  position: number;
}

export interface TestimonialsConfig {
  testimonials: TestimonialItem[];
}

export const DEFAULT_TESTIMONIALS_CONFIG: TestimonialsConfig = {
  testimonials: [
    {
      id: "test-1",
      name: "Tanvir Ahmed",
      role: "Top Reseller Partner",
      quote: "Bitoron.bd changed my life! I started with zero investment and now earn ৳50,000+ monthly. Highly recommended!",
      avatarUrl: "",
      rating: 5,
      sourceType: "Reseller",
      verified: true,
      enabled: true,
      position: 1,
    },
    {
      id: "test-2",
      name: "Nusrat Jahan",
      role: "Beauty Influencer & Reseller",
      quote: "The product quality and support are excellent. My customers are happy and so am I. Thank you Bitoron!",
      avatarUrl: "",
      rating: 5,
      sourceType: "Reseller",
      verified: true,
      enabled: true,
      position: 2,
    },
    {
      id: "test-3",
      name: "Rafiqul Islam",
      role: "Student & Part-time Reseller",
      quote: "As a student, this is the perfect way to earn. Easy process and good profit margin. Love it!",
      avatarUrl: "",
      rating: 5,
      sourceType: "Reseller",
      verified: true,
      enabled: true,
      position: 3,
    },
  ],
};

export async function getTestimonialsConfig(): Promise<TestimonialsConfig> {
  const setting = await repository.findByKey("homepage_testimonials");
  if (!setting || !setting.value || typeof setting.value !== "object") {
    return DEFAULT_TESTIMONIALS_CONFIG;
  }
  const val = setting.value as Partial<TestimonialsConfig>;
  if (!Array.isArray(val.testimonials)) {
    return DEFAULT_TESTIMONIALS_CONFIG;
  }
  return {
    testimonials: val.testimonials.map((t, index) => ({
      id: typeof t.id === "string" ? t.id : `test-${index + 1}`,
      name: typeof t.name === "string" ? t.name.trim() : "",
      role: typeof t.role === "string" ? t.role.trim() : "Reseller",
      quote: typeof t.quote === "string" ? t.quote.trim() : "",
      avatarUrl: typeof t.avatarUrl === "string" ? t.avatarUrl.trim() : undefined,
      rating: typeof t.rating === "number" ? Math.min(5, Math.max(1, t.rating)) : 5,
      sourceType: typeof t.sourceType === "string" ? t.sourceType.trim() : "Reseller",
      verified: typeof t.verified === "boolean" ? t.verified : true,
      enabled: typeof t.enabled === "boolean" ? t.enabled : true,
      position: typeof t.position === "number" ? t.position : index + 1,
    })),
  };
}

export async function setTestimonialsConfig(config: TestimonialsConfig): Promise<TestimonialsConfig> {
  await repository.setSetting(
    "homepage_testimonials",
    config,
    "Homepage Testimonials Configuration",
  );
  return config;
}
