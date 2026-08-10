import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/serverAuth";
import ChangePasswordForm from "@/components/account/ChangePasswordForm";

export const metadata: Metadata = {
  title: "My Account | Bitoron.bd",
  robots: { index: false, follow: false },
};

/**
 * Role-agnostic account page — the one password-change surface for every
 * role (CUSTOMER, RESELLER, ADMIN, MANAGER, SUPER_ADMIN), rather than three
 * separate ones. Protected by `middleware.ts`'s existing `/profile/:path*`
 * matcher (previously unused — no page existed behind it) and re-checked
 * here server-side.
 */
export default async function ProfilePage() {
  let identity;
  try {
    identity = await requireAuth();
  } catch {
    redirect("/login?redirectTo=/profile");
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

      <ChangePasswordForm />
    </div>
  );
}
