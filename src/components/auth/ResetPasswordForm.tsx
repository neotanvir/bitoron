"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import AuthForm from "@/components/auth/AuthForm";
import PasswordField from "@/components/auth/PasswordField";
import {
  hasNoErrors,
  validateResetPassword,
  type FieldErrors,
  type ResetPasswordInput,
} from "@/lib/auth";

interface ResetPasswordFormProps {
  token: string;
}

export default function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const { resetPassword } = useAuth();

  const [values, setValues] = useState<ResetPasswordInput>({
    token,
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<FieldErrors<ResetPasswordInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  function update(patch: Partial<ResetPasswordInput>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  async function handleSubmit() {
    const fieldErrors = validateResetPassword(values);
    setErrors(fieldErrors);
    if (!hasNoErrors(fieldErrors)) return;

    setLoading(true);
    setFormError(null);
    const result = await resetPassword(values);
    setLoading(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-success-500/10 text-success-600">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <p className="text-sm text-ink-600">
          Your password has been reset. You can now log in with your new password.
        </p>
        <Link
          href="/login"
          className="text-sm font-semibold text-primary-600 hover:text-primary-700"
        >
          Go to login
        </Link>
      </div>
    );
  }

  return (
    <AuthForm
      onSubmit={handleSubmit}
      submitLabel="Reset Password"
      loading={loading}
      error={formError}
    >
      <PasswordField
        label="New Password"
        value={values.password}
        onChange={(password) => update({ password })}
        error={errors.password}
        autoComplete="new-password"
        required
      />
      <PasswordField
        label="Confirm New Password"
        value={values.confirmPassword}
        onChange={(confirmPassword) => update({ confirmPassword })}
        error={errors.confirmPassword}
        autoComplete="new-password"
        required
      />
    </AuthForm>
  );
}
