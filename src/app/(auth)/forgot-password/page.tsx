import type { Metadata } from "next";
import GuestOnly from "@/components/auth/GuestOnly";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthCard from "@/components/auth/AuthCard";
import AuthHeader from "@/components/auth/AuthHeader";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Forgot Password | Bitoron.bd",
  description: "Reset your Bitoron.bd account password.",
};

export default function ForgotPasswordPage() {
  return (
    <GuestOnly>
      <AuthLayout>
        <AuthCard>
          <AuthHeader
            title="Forgot your password?"
            subtitle="Enter your email and we'll send you a reset link"
          />
          <ForgotPasswordForm />
        </AuthCard>
      </AuthLayout>
    </GuestOnly>
  );
}
