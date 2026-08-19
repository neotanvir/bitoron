import SectionEditorClient from "@/components/admin/homepage/SectionEditorClient";
import { getAdminCategoriesAction } from "@/app/actions/admin/catalogActions";
import {
  getAdminFeaturedCategoriesConfigAction,
  getAdminPromoBannersAction,
  getAdminHomepageStatsAction,
  getAdminTestimonialsAction,
} from "@/app/actions/admin/homepageActions";

export default async function AdminHomepageSectionPage({
  params,
}: {
  params: Promise<{ sectionId: string }>;
}) {
  const { sectionId } = await params;
  const [categoriesRes, featuredRes, bannersRes, statsRes, testimonialsRes] = await Promise.all([
    getAdminCategoriesAction(),
    getAdminFeaturedCategoriesConfigAction(),
    getAdminPromoBannersAction(),
    getAdminHomepageStatsAction(),
    getAdminTestimonialsAction(),
  ]);

  const realCategories = categoriesRes.success ? categoriesRes.categories : [];
  const featuredConfig = featuredRes.success ? featuredRes.config : null;
  const bannersConfig = bannersRes.success ? bannersRes.config : null;
  const statsConfig = statsRes.success ? statsRes.config : null;
  const testimonialsConfig = testimonialsRes.success ? testimonialsRes.config : null;

  return (
    <SectionEditorClient
      id={sectionId}
      realCategories={realCategories}
      initialFeaturedConfig={featuredConfig}
      initialPromoBannersConfig={bannersConfig}
      initialHomepageStatsConfig={statsConfig}
      initialTestimonialsConfig={testimonialsConfig}
    />
  );
}
