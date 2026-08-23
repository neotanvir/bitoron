import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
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
      <Link
        href="/admin/settings"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 transition-colors hover:text-primary-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Settings
      </Link>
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
