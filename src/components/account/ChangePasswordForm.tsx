"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import AuthForm from "@/components/auth/AuthForm";
import PasswordField from "@/components/auth/PasswordField";
import { hasNoErrors, validateChangePassword, type ChangePasswordInput, type FieldErrors } from "@/lib/auth";

const EMPTY_VALUES: ChangePasswordInput = {
  currentPassword: "",
  newPassword: "",
  confirmNewPassword: "",
};

/**
 * Self-service password change for any signed-in role (customer, reseller,
 * or admin-tier). Wraps Better Auth's own `changePassword` with
 * `revokeOtherSessions: true` — every other device is signed out on success;
 * the device used to submit this form stays signed in.
 */
export default function ChangePasswordForm() {
  const { changePassword } = useAuth();

  const [values, setValues] = useState<ChangePasswordInput>(EMPTY_VALUES);
  const [errors, setErrors] = useState<FieldErrors<ChangePasswordInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  function update(patch: Partial<ChangePasswordInput>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  async function handleSubmit() {
    const fieldErrors = validateChangePassword(values);
    setErrors(fieldErrors);
    if (!hasNoErrors(fieldErrors)) return;

    setLoading(true);
    setFormError(null);
    const result = await changePassword(values);
    setLoading(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setValues(EMPTY_VALUES);
    setDone(true);
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
      <div>
        <h2 className="text-base font-bold text-ink-900">Change password</h2>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-ink-500">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
          Changing your password signs you out on every other device. This device stays signed in.
        </p>
      </div>

      {done && (
        <p className="flex items-center gap-2 rounded-lg bg-success-500/10 px-3 py-2 text-sm font-medium text-success-600">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          Password changed. You&rsquo;re still signed in here; other devices have been signed out.
        </p>
      )}

      <AuthForm onSubmit={handleSubmit} submitLabel="Change password" loading={loading} error={formError}>
        <PasswordField
          label="Current password"
          value={values.currentPassword}
          onChange={(currentPassword) => update({ currentPassword })}
          error={errors.currentPassword}
          autoComplete="current-password"
          required
        />
        <PasswordField
          label="New password"
          value={values.newPassword}
          onChange={(newPassword) => update({ newPassword })}
          error={errors.newPassword}
          autoComplete="new-password"
          required
        />
        <PasswordField
          label="Confirm new password"
          value={values.confirmNewPassword}
          onChange={(confirmNewPassword) => update({ confirmNewPassword })}
          error={errors.confirmNewPassword}
          autoComplete="new-password"
          required
        />
      </AuthForm>
    </div>
  );
}
