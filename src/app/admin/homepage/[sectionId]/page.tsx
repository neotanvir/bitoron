import SectionEditorClient from "@/components/admin/homepage/SectionEditorClient";
import { getAdminCategoriesAction } from "@/app/actions/admin/catalogActions";
import { getAdminFeaturedCategoriesConfigAction } from "@/app/actions/admin/homepageActions";

export default async function AdminHomepageSectionPage({
  params,
}: {
  params: Promise<{ sectionId: string }>;
}) {
  const { sectionId } = await params;
  const [categoriesRes, configRes] = await Promise.all([
    getAdminCategoriesAction(),
    getAdminFeaturedCategoriesConfigAction(),
  ]);

  const realCategories = categoriesRes.success ? categoriesRes.categories : [];
  const featuredConfig = configRes.success ? configRes.config : null;

  return (
    <SectionEditorClient
      id={sectionId}
      realCategories={realCategories}
      initialFeaturedConfig={featuredConfig}
    />
  );
}
