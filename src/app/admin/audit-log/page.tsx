import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import AuditLogViewer from "@/components/admin/audit/AuditLogViewer";
import { requireRole } from "@/lib/auth/serverAuth";
import { getAuditLogAction } from "@/app/actions/admin/auditLogActions";

export const metadata: Metadata = {
  title: "Audit Log | Bitoron.bd Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * ADMIN/SUPER_ADMIN only — re-checked here so a MANAGER hitting this URL
 * directly is redirected, not shown a broken/empty screen (the layout's own
 * gate admits MANAGER for the rest of /admin, so this page can't rely on it
 * alone).
 */
export default async function AdminAuditLogPage() {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
  } catch {
    redirect("/admin");
  }

  const result = await getAuditLogAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Audit Log"
        description="Every recorded administrative and financial action across the platform."
      />
      <AuditLogViewer initialRows={result.rows} />
    </div>
  );
}
