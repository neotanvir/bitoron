"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import AuthForm from "@/components/auth/AuthForm";
import PasswordField from "@/components/auth/PasswordField";
import SocialLoginButtons from "@/components/auth/SocialLoginButtons";
import TextField from "@/components/ui/TextField";
import {
  hasNoErrors,
  validateRegister,
  withRedirect,
  type FieldErrors,
  type RegisterInput,
} from "@/lib/auth";

interface RegisterFormProps {
  redirectTo: string;
  /**
   * When true, email is mandatory (reseller registration via /register?role=reseller).
   * When false (default), email is optional (customer registration).
   */
  requireEmail?: boolean;
  /** Set for reseller registration — creates a Reseller profile + role after signup. */
  role?: "reseller";
}

export default function RegisterForm({ redirectTo, requireEmail = false, role }: RegisterFormProps) {
  const router = useRouter();
  const { register } = useAuth();
  const termsId = useId();

  const [values, setValues] = useState<RegisterInput>({
    name: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    acceptTerms: false,
    role,
  });
  const [errors, setErrors] = useState<FieldErrors<RegisterInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function update(patch: Partial<RegisterInput>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  async function handleSubmit() {
    const fieldErrors = validateRegister(values, { requireEmail });
    setErrors(fieldErrors);
    if (!hasNoErrors(fieldErrors)) return;

    setLoading(true);
    setFormError(null);
    const result = await register(values);
    setLoading(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    router.replace(redirectTo);
  }

  return (
    <AuthForm
      onSubmit={handleSubmit}
      submitLabel="Create Account"
      loading={loading}
      error={formError}
      footer={
        <div className="flex flex-col gap-4">
          <SocialLoginButtons />
          <p className="text-center text-sm text-ink-500">
            Already have an account?{" "}
            <Link
              href={withRedirect("/login", redirectTo)}
              className="font-semibold text-primary-600 hover:text-primary-700"
            >
              Log in
            </Link>
          </p>
        </div>
      }
    >
      <TextField
        label="Full Name"
        value={values.name}
        onChange={(name) => update({ name })}
        error={errors.name}
        autoComplete="name"
        required
      />
      <TextField
        label={requireEmail ? "Email" : "Email (optional)"}
        type="email"
        inputMode="email"
        value={values.email}
        onChange={(email) => update({ email })}
        error={errors.email}
        autoComplete="email"
        required={requireEmail}
      />
      <TextField
        label="Phone Number"
        type="tel"
        inputMode="tel"
        value={values.phone}
        onChange={(phone) => update({ phone })}
        error={errors.phone}
        autoComplete="tel"
        placeholder="01712345678"
        required
      />
      <PasswordField
        label="Password"
        value={values.password}
        onChange={(password) => update({ password })}
        error={errors.password}
        autoComplete="new-password"
        required
      />
      <PasswordField
        label="Confirm Password"
        value={values.confirmPassword}
        onChange={(confirmPassword) => update({ confirmPassword })}
        error={errors.confirmPassword}
        autoComplete="new-password"
        required
      />

      <div className="flex flex-col gap-1">
        <label htmlFor={termsId} className="flex items-start gap-2 text-sm text-ink-600">
          <input
            id={termsId}
            type="checkbox"
            checked={values.acceptTerms}
            onChange={(event) => update({ acceptTerms: event.target.checked })}
            className="mt-0.5 size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
          <span>
            I agree to the{" "}
            <Link href="/terms" className="font-semibold text-primary-600 hover:text-primary-700">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="font-semibold text-primary-600 hover:text-primary-700">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {errors.acceptTerms && (
          <p className="text-xs font-medium text-accent-500">{errors.acceptTerms}</p>
        )}
      </div>
    </AuthForm>
  );
}
