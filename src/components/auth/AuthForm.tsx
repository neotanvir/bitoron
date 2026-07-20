"use client";

import type { FormEvent, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import Button from "@/components/ui/Button";

interface AuthFormProps {
  onSubmit: () => void;
  submitLabel: string;
  loading?: boolean;
  /** Form-level error (e.g. invalid credentials), announced to assistive tech. */
  error?: string | null;
  children: ReactNode;
  /** Content rendered below the submit button (social buttons, cross-links). */
  footer?: ReactNode;
}

/** Shared form shell for the auth screens: error alert, fields, submit, footer. */
export default function AuthForm({
  onSubmit,
  submitLabel,
  loading = false,
  error,
  children,
  footer,
}: AuthFormProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!loading) onSubmit();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500"
        >
          {error}
        </p>
      )}

      {children}

      <Button type="submit" size="lg" disabled={loading} className="w-full">
        {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {submitLabel}
      </Button>

      {footer}
    </form>
  );
}
