"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { updateThemeSettingsAction } from "@/app/actions/admin/settingsActions";
import { useToast } from "@/components/ui/ToastProvider";
import {
  DEFAULT_THEME_CONFIG,
  isValidHexColor,
  normalizeHexColor,
  type ThemeConfig,
} from "@/lib/theme/themeConfig";

interface ThemeSettingsFormProps {
  initialConfig: ThemeConfig;
  initialUpdatedAt: string | null;
}

interface ColorFieldProps {
  label: string;
  value: string;
  defaultValue: string;
  error?: string;
  onChange: (val: string) => void;
}

function ColorField({ label, value, defaultValue, error, onChange }: ColorFieldProps) {
  // Safe hex for native <input type="color"> (must be 6-digit hex)
  const safePickerHex = isValidHexColor(value)
    ? normalizeHexColor(value, defaultValue)
    : normalizeHexColor(defaultValue, "#000000");

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-ink-900">{label}</label>
        <span className="text-[10px] font-mono text-ink-400">Default: {defaultValue}</span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={safePickerHex}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="size-9 shrink-0 cursor-pointer rounded-lg border border-gray-200 bg-white p-0.5 shadow-xs"
          title={`Pick ${label}`}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={defaultValue}
          className={`h-9 flex-1 rounded-lg border px-3 text-xs font-mono text-ink-900 transition-colors focus:outline-hidden ${
            error
              ? "border-accent-500 bg-accent-500/5 focus:border-accent-500"
              : "border-gray-200 bg-white focus:border-primary-500"
          }`}
        />
      </div>
      {error && <p className="text-[11px] font-medium text-accent-500">{error}</p>}
    </div>
  );
}

export default function ThemeSettingsForm({ initialConfig, initialUpdatedAt }: ThemeSettingsFormProps) {
  const { success, error: toastError } = useToast();
  const [config, setConfig] = useState<ThemeConfig>(initialConfig);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);
  const [errors, setErrors] = useState<Partial<Record<keyof ThemeConfig, string>>>({});
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  function patchConfig(patch: Partial<ThemeConfig>) {
    setConfig((prev) => ({ ...prev, ...patch }));
    // Clear validation error for modified field
    const fieldKey = Object.keys(patch)[0] as keyof ThemeConfig;
    if (fieldKey && errors[fieldKey]) {
      setErrors((prev) => ({ ...prev, [fieldKey]: undefined }));
    }
  }

  function validate(): boolean {
    const newErrors: Partial<Record<keyof ThemeConfig, string>> = {};
    const fields: (keyof ThemeConfig)[] = [
      "primaryColor",
      "primaryHoverColor",
      "primaryLightColor",
      "secondaryColor",
      "accentColor",
      "heroBackgroundColor",
      "textOnPrimaryColor",
    ];

    for (const key of fields) {
      const val = config[key];
      if (!val || !isValidHexColor(val)) {
        newErrors[key] = "Must be a valid HEX color code (e.g. #FD8C23 or #FFF)";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSave() {
    if (!validate()) {
      toastError("Please fix invalid HEX color values before saving.");
      return;
    }

    setSaving(true);
    const result = await updateThemeSettingsAction(config);
    setSaving(false);

    if (!result.success) {
      toastError(result.error ?? "Failed to update theme settings.");
      return;
    }

    setConfig(result.config);
    setUpdatedAt(new Date().toISOString());
    success("Theme & branding colors saved successfully!");
  }

  // Interactive Live Preview Styles
  const previewPrimary = isValidHexColor(config.primaryColor) ? config.primaryColor : "#FD8C23";
  const previewPrimaryHover = isValidHexColor(config.primaryHoverColor) ? config.primaryHoverColor : "#E87916";
  const previewPrimaryLight = isValidHexColor(config.primaryLightColor) ? config.primaryLightColor : "#FFF3E6";
  const previewAccent = isValidHexColor(config.accentColor) ? config.accentColor : "#FD8C23";
  const previewHero = isValidHexColor(config.heroBackgroundColor) ? config.heroBackgroundColor : "#FD8C23";
  const previewTextOnPrimary = isValidHexColor(config.textOnPrimaryColor) ? config.textOnPrimaryColor : "#FFFFFF";

  return (
    <section className="flex flex-col gap-6 rounded-2xl border border-gray-100 bg-white p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-bold text-ink-900">Theme & Branding Colors</h2>
        <p className="text-xs text-ink-500">
          Centralized brand color system for buttons, navigation accents, homepage hero, and interactive components.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <ColorField
          label="Primary Brand Color"
          value={config.primaryColor}
          defaultValue="#FD8C23"
          error={errors.primaryColor}
          onChange={(val) => patchConfig({ primaryColor: val })}
        />
        <ColorField
          label="Primary Hover Color"
          value={config.primaryHoverColor}
          defaultValue="#E87916"
          error={errors.primaryHoverColor}
          onChange={(val) => patchConfig({ primaryHoverColor: val })}
        />
        <ColorField
          label="Primary Light Background"
          value={config.primaryLightColor}
          defaultValue="#FFF3E6"
          error={errors.primaryLightColor}
          onChange={(val) => patchConfig({ primaryLightColor: val })}
        />
        <ColorField
          label="Secondary Color"
          value={config.secondaryColor}
          defaultValue="#4B5563"
          error={errors.secondaryColor}
          onChange={(val) => patchConfig({ secondaryColor: val })}
        />
        <ColorField
          label="Accent Color"
          value={config.accentColor}
          defaultValue="#FD8C23"
          error={errors.accentColor}
          onChange={(val) => patchConfig({ accentColor: val })}
        />
        <ColorField
          label="Homepage Hero Background"
          value={config.heroBackgroundColor}
          defaultValue="#FD8C23"
          error={errors.heroBackgroundColor}
          onChange={(val) => patchConfig({ heroBackgroundColor: val })}
        />
        <ColorField
          label="Text on Primary"
          value={config.textOnPrimaryColor}
          defaultValue="#FFFFFF"
          error={errors.textOnPrimaryColor}
          onChange={(val) => patchConfig({ textOnPrimaryColor: val })}
        />
      </div>

      {/* Live Interactive Preview */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">Live Theme Preview</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Primary Button */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-ink-400">Primary Button</span>
            <button
              type="button"
              style={{ backgroundColor: previewPrimary, color: previewTextOnPrimary }}
              className="h-9 rounded-lg px-4 text-xs font-semibold shadow-xs transition-opacity hover:opacity-95"
            >
              Buy Now
            </button>
          </div>

          {/* Primary Hover Button */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-ink-400">Hover State</span>
            <button
              type="button"
              style={{ backgroundColor: previewPrimaryHover, color: previewTextOnPrimary }}
              className="h-9 rounded-lg px-4 text-xs font-semibold shadow-xs"
            >
              Hover Active
            </button>
          </div>

          {/* Light Background & Accent */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-ink-400">Light Card & Accent Badge</span>
            <div
              style={{ backgroundColor: previewPrimaryLight, borderColor: previewPrimary }}
              className="flex h-9 items-center justify-between rounded-lg border px-3 text-xs font-medium"
            >
              <span style={{ color: previewPrimary }}>Card Text</span>
              <span
                style={{ backgroundColor: previewAccent, color: previewTextOnPrimary }}
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              >
                Badge
              </span>
            </div>
          </div>

          {/* Hero Banner Preview */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-ink-400">Hero Section</span>
            <div
              style={{ backgroundColor: previewHero, color: previewTextOnPrimary }}
              className="flex h-9 items-center justify-center rounded-lg px-3 text-xs font-bold"
            >
              Hero Banner
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs text-ink-400">
          {updatedAt ? `Last saved: ${new Date(updatedAt).toLocaleString()}` : "Using default Bitoron theme"}
        </span>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="button" variant="secondary" onClick={() => setResetOpen(true)} disabled={saving}>
            Reset to Default Colors
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save Theme & Branding Colors"}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Reset all theme colors to Bitoron default branding colors?"
        description="This won't be saved until you click “Save Theme & Branding Colors”."
        confirmLabel="Reset Colors"
        onConfirm={() => {
          setConfig({ ...DEFAULT_THEME_CONFIG });
          setErrors({});
          setResetOpen(false);
        }}
        onCancel={() => setResetOpen(false)}
      />
    </section>
  );
}
