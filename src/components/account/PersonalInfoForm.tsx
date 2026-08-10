"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import { useAuth } from "@/components/auth/AuthProvider";
import { hasNoErrors, validateProfileInfo, type FieldErrors, type ProfileInfoInput } from "@/lib/auth";
import { updateOwnProfileAction, type OwnProfileData } from "@/app/actions/account/profileActions";

interface PersonalInfoFormProps {
  initialProfile: OwnProfileData;
}

/**
 * Self-service name/phone editor — identical for every role (all scoping
 * happens server-side in `updateOwnProfileAction` via the caller's own
 * session id). Deliberately excludes email: email changes go through the
 * separate, verification-gated `ChangeEmailForm`.
 */
export default function PersonalInfoForm({ initialProfile }: PersonalInfoFormProps) {
  const { refreshSession } = useAuth();

  const [values, setValues] = useState<ProfileInfoInput>({
    name: initialProfile.name,
    phone: initialProfile.phone,
  });
  const [errors, setErrors] = useState<FieldErrors<ProfileInfoInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function update(patch: Partial<ProfileInfoInput>) {
    setSaved(false);
    setValues((prev) => ({ ...prev, ...patch }));
  }

  async function handleSubmit() {
    const fieldErrors = validateProfileInfo(values);
    setErrors(fieldErrors);
    if (!hasNoErrors(fieldErrors)) return;

    setSaving(true);
    setFormError(null);
    const result = await updateOwnProfileAction(values);
    setSaving(false);

    if (!result.success) {
      setFormError(result.error ?? "Failed to update profile.");
      return;
    }
    setSaved(true);
    await refreshSession();
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
      <div>
        <h2 className="text-base font-bold text-ink-900">Personal information</h2>
        <p className="mt-1 text-xs text-ink-500">Your name and phone number.</p>
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
          {formError}
        </p>
      )}

      {saved && (
        <p className="flex items-center gap-2 rounded-lg bg-success-500/10 px-3 py-2 text-sm font-medium text-success-600">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          Profile updated.
        </p>
      )}

      <div className="flex flex-col gap-4 sm:flex-row">
        <TextField
          label="Full name"
          value={values.name}
          onChange={(name) => update({ name })}
          error={errors.name}
          autoComplete="name"
          required
          className="flex-1"
        />
        <TextField
          label="Phone number"
          value={values.phone}
          onChange={(phone) => update({ phone })}
          error={errors.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          className="flex-1"
        />
      </div>

      <div>
        <Button type="button" onClick={handleSubmit} loading={saving} disabled={saving}>
          Save changes
        </Button>
      </div>
    </div>
  );
}
