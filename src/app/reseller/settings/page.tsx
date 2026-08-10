import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Container from "@/components/ui/Container";
import PersonalInfoForm from "@/components/account/PersonalInfoForm";
import ChangeEmailForm from "@/components/account/ChangeEmailForm";
import ChangePasswordForm from "@/components/account/ChangePasswordForm";
import StoreProfileForm from "@/components/reseller/StoreProfileForm";
import { requireRole } from "@/lib/auth/serverAuth";
import { getOwnProfileAction } from "@/app/actions/account/profileActions";
import { getCurrentResellerProfileAction } from "@/app/actions/reseller/profileActions";

export const metadata: Metadata = {
  title: "Settings | Reseller Partner Dashboard | Bitoron.bd",
};

export const dynamic = "force-dynamic";

/**
 * The reseller "Settings → Profile" surface, linked from the dashboard
 * header. Same `["ADMIN","SUPER_ADMIN","RESELLER"]` guard as `/reseller`.
 */
export default async function ResellerSettingsPage() {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN", "RESELLER"]);
  } catch {
    redirect("/login?redirectTo=/reseller/settings");
  }

  const [profileResult, resellerResult] = await Promise.all([
    getOwnProfileAction(),
    getCurrentResellerProfileAction(),
  ]);

  if (!profileResult.success || !profileResult.profile) {
    redirect("/reseller");
  }

  return (
    <div className="py-8 sm:py-10">
      <Container className="flex max-w-3xl flex-col gap-6">
        <div>
          <Link
            href="/reseller"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-primary-600"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to dashboard
          </Link>
          <h1 className="mt-3 text-xl font-bold text-ink-900 sm:text-2xl">Settings</h1>
          <p className="mt-1 text-sm text-ink-500">Your account and store profile.</p>
        </div>

        <PersonalInfoForm initialProfile={profileResult.profile} />
        <ChangeEmailForm currentEmail={profileResult.profile.email} />
        <ChangePasswordForm />

        {resellerResult.success && resellerResult.reseller && (
          <StoreProfileForm initialProfile={resellerResult.reseller} />
        )}
      </Container>
    </div>
  );
}
