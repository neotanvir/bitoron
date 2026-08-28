import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/serverAuth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import BackupRecoveryCenter from "@/components/admin/backup/BackupRecoveryCenter";
import { getBackupStatusAction, getBackupHistoryAction } from "@/app/actions/admin/backupActions";

export const metadata: Metadata = {
  title: "Backup & Recovery | Bitoron.bd Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * SUPER_ADMIN-only, same pattern as /admin/settings/roles: the layout's
 * ["ADMIN","SUPER_ADMIN","MANAGER"] gate alone would let ADMIN/MANAGER
 * reach this URL directly, so it's re-checked here — the server-side check
 * is what actually enforces the restriction, not AdminSidebar hiding the
 * nav link (see AdminSidebar's NAV_ITEM_ROLES).
 */
export default async function BackupRecoveryPage() {
  let admin;
  try {
    admin = await requireRole(["SUPER_ADMIN"]);
  } catch {
    redirect("/admin");
  }

  const [statusResult, historyResult] = await Promise.all([getBackupStatusAction(), getBackupHistoryAction()]);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Backup & Recovery Center"
        description="Production database backups, integrity verification, and gated restore — SUPER_ADMIN only."
      />
      <BackupRecoveryCenter
        currentAdminEmail={admin.email ?? ""}
        initialStatus={statusResult.success ? (statusResult.data ?? null) : null}
        initialHistory={historyResult.success ? (historyResult.data ?? []) : []}
      />
    </div>
  );
}
