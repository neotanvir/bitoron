import { notFound } from "next/navigation";
import SectionEditorClient from "@/components/admin/homepage/SectionEditorClient";
import { getAdminCategoriesAction } from "@/app/actions/admin/catalogActions";
import {
  getAdminFeaturedCategoriesConfigAction,
  getAdminHeroSlidesAction,
  getAdminPromoBannersAction,
  getAdminHomepageStatsAction,
  getAdminTestimonialsAction,
} from "@/app/actions/admin/homepageActions";
import { getHomepageSectionDefinition } from "@/lib/homepage/sectionConfigSettings";
import { getHomepageSectionConfig } from "@/lib/homepage/sectionConfigSettings";

export default async function AdminHomepageSectionPage({
  params,
}: {
  params: Promise<{ sectionId: string }>;
}) {
  const { sectionId } = await params;
  const definition = getHomepageSectionDefinition(sectionId);
  if (!definition) notFound();

  const [
    categoriesRes,
    featuredRes,
    heroSlidesRes,
    bannersRes,
    statsRes,
    testimonialsRes,
    sectionConfig,
  ] = await Promise.all([
    getAdminCategoriesAction(),
    getAdminFeaturedCategoriesConfigAction(),
    getAdminHeroSlidesAction(),
    getAdminPromoBannersAction(),
    getAdminHomepageStatsAction(),
    getAdminTestimonialsAction(),
    getHomepageSectionConfig(),
  ]);

  const realCategories = categoriesRes.success ? categoriesRes.categories : [];
  const featuredConfig = featuredRes.success ? featuredRes.config : null;
  const heroSlidesConfig = heroSlidesRes.success ? heroSlidesRes.config : null;
  const bannersConfig = bannersRes.success ? bannersRes.config : null;
  const statsConfig = statsRes.success ? statsRes.config : null;
  const testimonialsConfig = testimonialsRes.success ? testimonialsRes.config : null;

  return (
    <SectionEditorClient
      id={sectionId}
      realCategories={realCategories}
      initialConfig={sectionConfig}
      initialFeaturedConfig={featuredConfig}
      initialHeroSlidesConfig={heroSlidesConfig}
      initialPromoBannersConfig={bannersConfig}
      initialHomepageStatsConfig={statsConfig}
      initialTestimonialsConfig={testimonialsConfig}
    />
  );
}
