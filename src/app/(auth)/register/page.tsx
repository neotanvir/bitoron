import type { Metadata } from "next";
import GuestOnly from "@/components/auth/GuestOnly";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthCard from "@/components/auth/AuthCard";
import AuthHeader from "@/components/auth/AuthHeader";
import RegisterForm from "@/components/auth/RegisterForm";
import { sanitizeRedirect } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Create Account | Bitoron.bd",
  description: "Create your Bitoron.bd reseller account and start earning.",
};

interface RegisterPageProps {
  searchParams: Promise<{ redirect?: string | string[]; callbackUrl?: string | string[] }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const redirectTo = sanitizeRedirect(params.callbackUrl || params.redirect);

  return (
    <GuestOnly redirectTo={redirectTo}>
      <AuthLayout>
        <AuthCard>
          <AuthHeader
            title="Create your account"
            subtitle="Join Bitoron and start reselling with zero investment"
          />
          <RegisterForm redirectTo={redirectTo} />
        </AuthCard>
      </AuthLayout>
    </GuestOnly>
  );
}
