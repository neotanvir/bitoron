"use client";

import { useId, type ReactNode } from "react";

const controlBase =
  "w-full rounded-lg border bg-white px-3 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

function borderClass(error?: string): string {
  return error ? "border-accent-500" : "border-gray-200";
}

interface FieldShellProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}

function FieldShell({ id, label, required, error, hint, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-800">
        {label}
        {required && <span className="text-accent-500"> *</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-accent-500">{error}</p>
      ) : (
        hint && <p className="text-xs text-ink-400">{hint}</p>
      )}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "tel" | "url" | "number" | "date" | "color";
  placeholder?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  mono?: boolean;
  min?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Overrides the auto-generated id — set this when a caller needs a stable, predictable id to scroll/focus this field (e.g. jumping to the first invalid field after validation). */
  id?: string;
}

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  error,
  hint,
  mono,
  min,
  autoFocus,
  disabled,
  id: idProp,
}: TextFieldProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldShell id={id} label={label} required={required} error={error} hint={hint}>
      <input
        id={id}
        type={type}
        value={value}
        min={min}
        placeholder={placeholder}
        autoFocus={autoFocus}
        disabled={disabled}
        inputMode={type === "number" ? "decimal" : undefined}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        className={`h-11 ${controlBase} ${borderClass(error)} ${mono ? "font-mono" : ""} ${disabled ? "bg-gray-50 text-ink-400 cursor-not-allowed" : ""}`}
      />
    </FieldShell>
  );
}

interface TextareaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  disabled?: boolean;
}

export function TextareaField({
  label,
  value,
  onChange,
  rows = 4,
  placeholder,
  required,
  error,
  hint,
  disabled,
}: TextareaFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} required={required} error={error} hint={hint}>
      <textarea
        id={id}
        value={value}
        rows={rows}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        className={`py-2.5 ${controlBase} ${borderClass(error)} ${disabled ? "bg-gray-50 text-ink-400 cursor-not-allowed" : ""}`}
      />
    </FieldShell>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  disabled?: boolean;
  /** See TextField's `id` prop. */
  id?: string;
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  required,
  error,
  hint,
  disabled,
  id: idProp,
}: SelectFieldProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldShell id={id} label={label} required={required} error={error} hint={hint}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        className={`h-11 ${controlBase} ${borderClass(error)} ${disabled ? "bg-gray-50 text-ink-400 cursor-not-allowed" : ""}`}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

interface ToggleFieldProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  disabled?: boolean;
}

export function ToggleField({ label, checked, onChange, hint, disabled }: ToggleFieldProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-ink-800">{label}</span>
        {hint && <span className="text-xs text-ink-400">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
          checked ? "bg-primary-600" : "bg-gray-200"
        } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        <span
          className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}
