import AdminPageHeader from "@/components/admin/AdminPageHeader";
import HomepageManager from "@/components/admin/homepage/HomepageManager";
import { getHomepageSectionConfig } from "@/lib/homepage/sectionConfigSettings";

export default async function AdminHomepagePage() {
  const sectionConfig = await getHomepageSectionConfig();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Homepage"
        description="Control which sections appear on the storefront homepage, their order, and their content."
      />
      <HomepageManager initialConfig={sectionConfig} />
    </div>
  );
}
