import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import PersonalInfoForm from "@/components/account/PersonalInfoForm";
import ChangeEmailForm from "@/components/account/ChangeEmailForm";
import ChangePasswordForm from "@/components/account/ChangePasswordForm";
import { requireAuth } from "@/lib/auth/serverAuth";
import { getOwnProfileAction } from "@/app/actions/account/profileActions";

export const metadata: Metadata = {
  title: "Your Profile | Bitoron.bd Admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * The admin-tier "Settings → Profile" surface. Reachable from `/admin/settings`
 * and the topbar. Role gating is inherited from `admin/layout.tsx`
 * (`["ADMIN","SUPER_ADMIN","MANAGER"]`) — every admin-tier role can manage
 * their own account, so this page only re-checks that a session exists.
 */
export default async function AdminProfilePage() {
  let identity;
  try {
    identity = await requireAuth();
  } catch {
    redirect("/login?redirectTo=/admin/settings/profile");
  }

  const result = await getOwnProfileAction();
  if (!result.success || !result.profile) {
    redirect("/admin/settings");
  }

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
        title="Your Profile"
        description={`Account settings for ${identity.name}.`}
      />
      <div className="flex flex-col gap-5">
        <PersonalInfoForm initialProfile={result.profile} />
        <ChangeEmailForm currentEmail={result.profile.email} />
        <ChangePasswordForm />
      </div>
    </div>
  );
}
