import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import EmailTemplatesTable from "@/components/admin/settings/EmailTemplatesTable";
import { requireRole } from "@/lib/auth/serverAuth";
import { getEmailTemplatesAction } from "@/app/actions/admin/emailTemplateActions";

export const metadata: Metadata = {
  title: "Email Templates | Bitoron.bd Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminEmailTemplatesPage() {
  let user;
  try {
    user = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  } catch {
    redirect("/admin");
  }

  const primaryRole = user.roles.includes("SUPER_ADMIN") ? "SUPER_ADMIN" : "ADMIN";
  const result = await getEmailTemplatesAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Email Templates"
        description="View and customize platform email notifications, subject lines, and dynamic variable tokens."
      />
      <EmailTemplatesTable
        initialTemplates={result.templates}
        currentRole={primaryRole}
      />
    </div>
  );
}
