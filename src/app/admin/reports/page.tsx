import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ReportsClient from "@/components/admin/reports/ReportsClient";

export const metadata = {
  title: "Reports | Bitoron.bd Admin",
};

export default function AdminReportsPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Reports"
        description="Sales, daily, and business financial reports — computed from immutable order snapshots, not live catalog prices."
      />
      <ReportsClient />
    </div>
  );
}
