import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/serverAuth";
import PersonalInfoForm from "@/components/account/PersonalInfoForm";
import ChangeEmailForm from "@/components/account/ChangeEmailForm";
import ChangePasswordForm from "@/components/account/ChangePasswordForm";
import { getOwnProfileAction } from "@/app/actions/account/profileActions";

export const metadata: Metadata = {
  title: "My Account | Bitoron.bd",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Customer's canonical account/settings page. Admin-tier and reseller
 * accounts now have their own integrated Settings surfaces
 * (`/admin/settings/profile`, `/reseller/settings`) that render the same
 * shared components — this route remains for customers, who have no
 * dashboard shell to nest a Settings page into. Protected by
 * `middleware.ts`'s existing `/profile/:path*` matcher.
 */
export default async function ProfilePage() {
  let identity;
  try {
    identity = await requireAuth();
  } catch {
    redirect("/login?redirectTo=/profile");
  }

  const result = await getOwnProfileAction();
  if (!result.success || !result.profile) {
    redirect("/");
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-xl font-bold text-ink-900 sm:text-2xl">My Account</h1>
        <p className="mt-1 text-sm text-ink-500">
          Signed in as <span className="font-medium text-ink-700">{identity.name}</span>
          {identity.email ? ` (${identity.email})` : ""}
        </p>
      </div>

      <PersonalInfoForm initialProfile={result.profile} />
      <ChangeEmailForm currentEmail={result.profile.email} />
      <ChangePasswordForm />
    </div>
  );
}
