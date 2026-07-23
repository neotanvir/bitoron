import AdminPageHeader from "@/components/admin/AdminPageHeader";
import HomepageManager from "@/components/admin/homepage/HomepageManager";

export default function AdminHomepagePage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Homepage"
        description="Control which sections appear on the storefront homepage, their order, and their content."
      />
      <HomepageManager />
    </div>
  );
}
