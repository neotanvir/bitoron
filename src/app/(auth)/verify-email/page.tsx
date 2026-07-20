import type { Metadata } from "next";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthCard from "@/components/auth/AuthCard";
import AuthHeader from "@/components/auth/AuthHeader";
import VerifyEmail from "@/components/auth/VerifyEmail";

export const metadata: Metadata = {
  title: "Verify Email | Bitoron.bd",
  description: "Confirm your Bitoron.bd email address.",
};

interface VerifyEmailPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  return (
    <AuthLayout>
      <AuthCard>
        <AuthHeader title="Verify your email" subtitle="Confirm your address to secure your account" />
        <VerifyEmail token={token} />
      </AuthCard>
    </AuthLayout>
  );
}
