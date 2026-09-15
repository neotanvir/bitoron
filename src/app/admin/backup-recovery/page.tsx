import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import BackupRecoveryCenter from "@/components/admin/backup/BackupRecoveryCenter";
import { getBackupCenterStateAction } from "@/app/actions/admin/backupActions";
import { requireSuperAdmin } from "@/lib/backup/authz";

export const metadata: Metadata = {
  title: "Backup & Recovery | Bitoron.bd Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * SUPER_ADMIN-only. The admin layout's ADMIN/SUPER_ADMIN/MANAGER gate is not
 * enough on its own, so the page re-checks with the same database-backed
 * guard every backup action uses (lib/backup/authz.ts).
 */
export default async function BackupRecoveryPage() {
  let admin;
  try {
    admin = await requireSuperAdmin();
  } catch {
    redirect("/admin");
  }

  const state = await getBackupCenterStateAction();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Backup & Recovery Center"
        description="Automatic, verified PostgreSQL recovery backups of the Bitoron application database, and an authorized, staged restore — SUPER_ADMIN only."
      />
      <BackupRecoveryCenter currentAdminEmail={admin.email ?? ""} initialState={state.success ? state.data : null} />
    </div>
  );
}
