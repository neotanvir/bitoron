"use client";

import { useState } from "react";
import { Mail, MailCheck } from "lucide-react";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import { useAuth } from "@/components/auth/AuthProvider";
import { hasNoErrors, validateChangeEmail, type ChangeEmailInput, type FieldErrors } from "@/lib/auth";

interface ChangeEmailFormProps {
  currentEmail: string | null;
}

/**
 * Verification-gated email change — submitting this form never updates the
 * stored email. It only requests Better Auth's `changeEmail` flow, which
 * sends a link to the new address (and, for already-verified accounts, a
 * confirmation link to the old one first). The email only changes once the
 * user clicks through — see `betterAuth.ts`'s `user.changeEmail` config.
 */
export default function ChangeEmailForm({ currentEmail }: ChangeEmailFormProps) {
  const { changeEmail } = useAuth();

  const [values, setValues] = useState<ChangeEmailInput>({ newEmail: "" });
  const [errors, setErrors] = useState<FieldErrors<ChangeEmailInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [requested, setRequested] = useState<string | null>(null);

  async function handleSubmit() {
    const fieldErrors = validateChangeEmail(values);
    setErrors(fieldErrors);
    if (!hasNoErrors(fieldErrors)) return;

    setLoading(true);
    setFormError(null);
    const result = await changeEmail(values);
    setLoading(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setRequested(values.newEmail);
    setValues({ newEmail: "" });
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
      <div>
        <h2 className="text-base font-bold text-ink-900">Email address</h2>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-500">
          <Mail className="size-3.5 shrink-0" aria-hidden="true" />
          Current: {currentEmail ? <span className="font-medium text-ink-700">{currentEmail}</span> : "No email on file"}
        </p>
      </div>

      {requested && (
        <p className="flex items-start gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm font-medium text-primary-700">
          <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          We sent a confirmation link to {requested}. Your email won&rsquo;t change until you open it and confirm.
        </p>
      )}

      {formError && (
        <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
          {formError}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextField
          label={currentEmail ? "New email address" : "Add an email address"}
          value={values.newEmail}
          onChange={(newEmail) => setValues({ newEmail })}
          error={errors.newEmail}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          className="flex-1"
        />
        <Button type="button" onClick={handleSubmit} loading={loading} disabled={loading}>
          {currentEmail ? "Change email" : "Add email"}
        </Button>
      </div>
    </div>
  );
}
