import type { Metadata } from "next";
import GuestOnly from "@/components/auth/GuestOnly";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthCard from "@/components/auth/AuthCard";
import AuthHeader from "@/components/auth/AuthHeader";
import RegisterForm from "@/components/auth/RegisterForm";
import { sanitizeRedirect } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Create Account | Bitoron.bd",
  description: "Create your Bitoron.bd account.",
};

interface RegisterPageProps {
  searchParams: Promise<{
    redirect?: string | string[];
    callbackUrl?: string | string[];
    role?: string | string[];
  }>;
}

function readRole(role: string | string[] | undefined): "reseller" | null {
  if (!role) return null;
  const value = Array.isArray(role) ? role[0] : role;
  return value === "reseller" ? "reseller" : null;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const redirectTo = sanitizeRedirect(params.callbackUrl || params.redirect);
  const role = readRole(params.role);
  const requireEmail = role === "reseller";

  return (
    <GuestOnly redirectTo={redirectTo}>
      <AuthLayout>
        <AuthCard>
          <AuthHeader
            title={requireEmail ? "Become a Reseller" : "Create your account"}
            subtitle={
              requireEmail
                ? "Apply to start reselling with zero investment"
                : "Join Bitoron and start shopping"
            }
          />
          <RegisterForm redirectTo={redirectTo} requireEmail={requireEmail} role={role ?? undefined} />
        </AuthCard>
      </AuthLayout>
    </GuestOnly>
  );
}
