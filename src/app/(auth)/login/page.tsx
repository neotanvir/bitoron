import type { Metadata } from "next";
import GuestOnly from "@/components/auth/GuestOnly";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthCard from "@/components/auth/AuthCard";
import AuthHeader from "@/components/auth/AuthHeader";
import LoginForm from "@/components/auth/LoginForm";
import { extractRedirectParam } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Log In | Bitoron.bd",
  description: "Log in to your Bitoron.bd reseller account.",
};

interface LoginPageProps {
  searchParams: Promise<{
    redirect?: string | string[];
    redirectTo?: string | string[];
    callbackUrl?: string | string[];
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const redirectTo = extractRedirectParam(params);

  return (
    <GuestOnly redirectTo={redirectTo}>
      <AuthLayout>
        <AuthCard>
          <AuthHeader title="Welcome back" subtitle="Log in to your Bitoron account" />
          <LoginForm redirectTo={redirectTo} />
        </AuthCard>
      </AuthLayout>
    </GuestOnly>
  );
}
