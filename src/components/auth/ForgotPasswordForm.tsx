"use client";

import { useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import AuthForm from "@/components/auth/AuthForm";
import TextField from "@/components/ui/TextField";
import {
  hasNoErrors,
  validateForgotPassword,
  type FieldErrors,
  type ForgotPasswordInput,
} from "@/lib/auth";

export default function ForgotPasswordForm() {
  const { requestPasswordReset } = useAuth();

  const [values, setValues] = useState<ForgotPasswordInput>({ email: "" });
  const [errors, setErrors] = useState<FieldErrors<ForgotPasswordInput>>({});
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit() {
    const fieldErrors = validateForgotPassword(values);
    setErrors(fieldErrors);
    if (!hasNoErrors(fieldErrors)) return;

    setLoading(true);
    await requestPasswordReset(values);
    setLoading(false);
    setSent(true);
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary-50 text-primary-600">
          <MailCheck className="size-6" aria-hidden="true" />
        </span>
        <p className="text-sm text-ink-600">
          If an account exists for <span className="font-semibold">{values.email}</span>, we&apos;ve
          sent a link to reset your password.
        </p>
        <Link
          href="/login"
          className="text-sm font-semibold text-primary-600 hover:text-primary-700"
        >
          Back to login
        </Link>
      </div>
    );
  }

  return (
    <AuthForm
      onSubmit={handleSubmit}
      submitLabel="Send Reset Link"
      loading={loading}
      footer={
        <p className="text-center text-sm text-ink-500">
          Remembered it?{" "}
          <Link href="/login" className="font-semibold text-primary-600 hover:text-primary-700">
            Back to login
          </Link>
        </p>
      }
    >
      <TextField
        label="Email"
        type="email"
        inputMode="email"
        value={values.email}
        onChange={(email) => setValues({ email })}
        error={errors.email}
        autoComplete="email"
        required
      />
    </AuthForm>
  );
}
