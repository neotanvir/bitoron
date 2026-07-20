import type { Metadata } from "next";
import GuestOnly from "@/components/auth/GuestOnly";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthCard from "@/components/auth/AuthCard";
import AuthHeader from "@/components/auth/AuthHeader";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Reset Password | Bitoron.bd",
  description: "Choose a new password for your Bitoron.bd account.",
};

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? (params.token[0] ?? "") : (params.token ?? "");

  return (
    <GuestOnly>
      <AuthLayout>
        <AuthCard>
          <AuthHeader title="Set a new password" subtitle="Choose a strong password you'll remember" />
          <ResetPasswordForm token={token} />
        </AuthCard>
      </AuthLayout>
    </GuestOnly>
  );
}
