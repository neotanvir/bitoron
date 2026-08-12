"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import AuthForm from "@/components/auth/AuthForm";
import PasswordField from "@/components/auth/PasswordField";
import RememberMeCheckbox from "@/components/auth/RememberMeCheckbox";
import SocialLoginButtons from "@/components/auth/SocialLoginButtons";
import TextField from "@/components/ui/TextField";
import {
  getRoleDashboard,
  hasNoErrors,
  validateLogin,
  withRedirect,
  type FieldErrors,
  type LoginCredentials,
} from "@/lib/auth";
import { getSessionUserAction } from "@/lib/actions/sessionActions";

interface LoginFormProps {
  redirectTo: string;
}

export default function LoginForm({ redirectTo }: LoginFormProps) {
  const router = useRouter();
  const { login } = useAuth();

  const [values, setValues] = useState<LoginCredentials>({
    email: "",
    password: "",
    rememberMe: false,
  });
  const [errors, setErrors] = useState<FieldErrors<LoginCredentials>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function update(patch: Partial<LoginCredentials>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  async function handleSubmit() {
    const fieldErrors = validateLogin(values);
    setErrors(fieldErrors);
    if (!hasNoErrors(fieldErrors)) return;

    setLoading(true);
    setFormError(null);
    const result = await login(values);
    setLoading(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    // Better Auth's client-side session object does not carry custom roles
    // (they live in the UserRole join table). Call the server action to get
    // the verified AuthenticatedUser (with roles[]) for an accurate redirect.
    const serverUser = await getSessionUserAction();
    const destination =
      redirectTo && redirectTo !== "/"
        ? redirectTo
        : getRoleDashboard(serverUser?.roles);
    router.replace(destination);
  }

  return (
    <AuthForm
      onSubmit={handleSubmit}
      submitLabel="Log In"
      loading={loading}
      error={formError}
      footer={
        <div className="flex flex-col gap-4">
          <SocialLoginButtons />
          <p className="text-center text-sm text-ink-500">
            Don&apos;t have an account?{" "}
            <Link
              href={withRedirect("/register", redirectTo)}
              className="font-semibold text-primary-600 hover:text-primary-700"
            >
              Create one
            </Link>
          </p>
        </div>
      }
    >
      <TextField
        label="Email or Phone Number"
        type="text"
        inputMode="text"
        value={values.email}
        onChange={(email) => update({ email })}
        error={errors.email}
        autoComplete="username"
        placeholder="01712345678 or name@example.com"
        required
      />
      <PasswordField
        label="Password"
        value={values.password}
        onChange={(password) => update({ password })}
        error={errors.password}
        autoComplete="current-password"
        required
      />
      <div className="flex items-center justify-between">
        <RememberMeCheckbox
          checked={values.rememberMe}
          onChange={(rememberMe) => update({ rememberMe })}
        />
        <Link
          href="/forgot-password"
          className="text-sm font-semibold text-primary-600 hover:text-primary-700"
        >
          Forgot password?
        </Link>
      </div>
    </AuthForm>
  );
}
