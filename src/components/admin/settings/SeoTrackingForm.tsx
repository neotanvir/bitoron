"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import { TextField, SelectField, TextareaField } from "@/components/admin/form";
import { updateSeoAndTrackingSettingsAction } from "@/app/actions/admin/settingsActions";
import { useToast } from "@/components/ui/ToastProvider";
import type { SeoAndTrackingConfig } from "@/lib/seo/trackingSettings";

interface SeoTrackingFormProps {
  initialConfig: SeoAndTrackingConfig;
  initialUpdatedAt: string | null;
}

export default function SeoTrackingForm({ initialConfig, initialUpdatedAt }: SeoTrackingFormProps) {
  const { success, error: toastError } = useToast();
  const [config, setConfig] = useState<SeoAndTrackingConfig>(initialConfig);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);
  const [saving, setSaving] = useState(false);

  function patchConfig(patch: Partial<SeoAndTrackingConfig>) {
    setConfig((prev) => ({ ...prev, ...patch }));
  }

  async function handleSave() {
    setSaving(true);
    const result = await updateSeoAndTrackingSettingsAction(config);
    setSaving(false);

    if (!result.success) {
      toastError(result.error ?? "Failed to update SEO & tracking settings.");
      return;
    }

    setConfig(result.config);
    setUpdatedAt(new Date().toISOString());
    success("SEO & tracking settings updated successfully.");
  }

  return (
    <section className="flex flex-col gap-6 rounded-2xl border border-gray-100 bg-white p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-bold text-ink-900">SEO, Search Console & Analytics Tracking</h2>
        <p className="text-xs text-ink-500">
          Manage global site title, meta descriptions, search engine verification tokens, Google Analytics, GTM, Meta Pixel, and ad tracking tags.
        </p>
      </div>

      {/* SEO Essentials */}
      <div className="flex flex-col gap-4 border-t border-gray-100 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">General SEO Metadata</h3>
        <TextField
          label="Site Title"
          value={config.siteTitle}
          onChange={(val) => patchConfig({ siteTitle: val })}
          placeholder="e.g. Bitoron.bd | Grow, Sell & Earn Without Inventory"
        />
        <TextareaField
          label="Meta Description"
          value={config.metaDescription}
          onChange={(val) => patchConfig({ metaDescription: val })}
          placeholder="Short summary for Google search results…"
        />
        <TextField
          label="Meta Keywords (comma-separated)"
          value={config.metaKeywords}
          onChange={(val) => patchConfig({ metaKeywords: val })}
          placeholder="e.g. reseller, ecommerce, bangladesh, online shop"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Canonical Base URL"
            value={config.canonicalUrl}
            onChange={(val) => patchConfig({ canonicalUrl: val })}
            placeholder="https://bitoron.bd"
          />
          <SelectField
            label="Robots Indexing Control"
            value={config.robotsIndexing}
            onChange={(val) => patchConfig({ robotsIndexing: val as SeoAndTrackingConfig["robotsIndexing"] })}
            options={[
              { value: "index_follow", label: "Index & Follow (Default - Allow search engines)" },
              { value: "noindex_nofollow", label: "NoIndex & NoFollow (Block search engines)" },
            ]}
          />
        </div>
      </div>

      {/* Open Graph & Twitter */}
      <div className="flex flex-col gap-4 border-t border-gray-100 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">Open Graph & Twitter Cards</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="OG Title (optional override)"
            value={config.ogTitle}
            onChange={(val) => patchConfig({ ogTitle: val })}
            placeholder="Title for Facebook/WhatsApp shares"
          />
          <TextField
            label="OG Image URL (optional override)"
            value={config.ogImage}
            onChange={(val) => patchConfig({ ogImage: val })}
            placeholder="https://example.com/og-banner.jpg"
          />
        </div>
        <TextareaField
          label="OG Description (optional override)"
          value={config.ogDescription}
          onChange={(val) => patchConfig({ ogDescription: val })}
          placeholder="Description for social shares…"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Twitter Card Title"
            value={config.twitterTitle}
            onChange={(val) => patchConfig({ twitterTitle: val })}
            placeholder="Title for X/Twitter shares"
          />
          <TextField
            label="Twitter Image URL"
            value={config.twitterImage}
            onChange={(val) => patchConfig({ twitterImage: val })}
            placeholder="https://example.com/twitter-banner.jpg"
          />
        </div>
        <TextareaField
          label="Twitter Description"
          value={config.twitterDescription}
          onChange={(val) => patchConfig({ twitterDescription: val })}
          placeholder="Description for X/Twitter shares…"
        />
      </div>

      {/* Search Engine Verifications */}
      <div className="flex flex-col gap-4 border-t border-gray-100 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">Webmaster & Search Engine Verification</h3>
        <p className="text-xs text-ink-400">
          Enter token values provided by Search Console. Verification tags are rendered server-side via Next.js metadata head tags.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Google Search Console Token"
            value={config.googleSearchConsoleVerification}
            onChange={(val) => patchConfig({ googleSearchConsoleVerification: val })}
            placeholder="e.g. abc123xyz (renders google-site-verification meta tag)"
          />
          <TextField
            label="Bing Webmaster Verification Code"
            value={config.bingWebmasterVerification}
            onChange={(val) => patchConfig({ bingWebmasterVerification: val })}
            placeholder="e.g. 1234567890ABCDEF (renders msvalidate.01 meta tag)"
          />
          <TextField
            label="Custom Verification Meta Name"
            value={config.customVerificationName}
            onChange={(val) => patchConfig({ customVerificationName: val })}
            placeholder="e.g. yandex-verification"
          />
          <TextField
            label="Custom Verification Meta Content Token"
            value={config.customVerificationContent}
            onChange={(val) => patchConfig({ customVerificationContent: val })}
            placeholder="e.g. 1234567890abcdef"
          />
        </div>
      </div>

      {/* Analytics & Advertising Tracking Pixels */}
      <div className="flex flex-col gap-4 border-t border-gray-100 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-500">Analytics & Ad Tracking Pixels</h3>

        <div className="rounded-lg bg-gray-50/80 p-3 text-xs text-ink-500">
          <p className="font-semibold text-ink-900">GA4 vs GTM Co-existence & Google Ads Note:</p>
          <ul className="mt-1 flex flex-col gap-1 list-disc pl-4">
            <li>
              <strong>Google Tag Manager vs Direct GA4:</strong> If you already configure Google Analytics (GA4) tags inside Google Tag Manager, leave the <em>Google Analytics Measurement ID</em> field blank to prevent duplicate pageviews.
            </li>
            <li>
              <strong>Google Ads:</strong> Configures the Google Ads Global Site Tag (`gtag`) for site-wide visitor measurement. Custom conversion events (e.g. purchase completion) are fired via GTM or specialized event tags.
            </li>
          </ul>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Google Analytics Measurement ID"
            value={config.googleAnalyticsId}
            onChange={(val) => patchConfig({ googleAnalyticsId: val })}
            placeholder="G-XXXXXXXXXX"
          />
          <TextField
            label="Google Tag Manager ID"
            value={config.googleTagManagerId}
            onChange={(val) => patchConfig({ googleTagManagerId: val })}
            placeholder="GTM-XXXXXXX"
          />
          <TextField
            label="Meta / Facebook Pixel ID"
            value={config.metaPixelId}
            onChange={(val) => patchConfig({ metaPixelId: val })}
            placeholder="e.g. 123456789012345"
          />
          <TextField
            label="TikTok Pixel ID"
            value={config.tikTokPixelId}
            onChange={(val) => patchConfig({ tikTokPixelId: val })}
            placeholder="e.g. C1234567890"
          />
          <TextField
            label="Google Ads Conversion ID"
            value={config.googleAdsConversionId}
            onChange={(val) => patchConfig({ googleAdsConversionId: val })}
            placeholder="AW-123456789"
          />
          <TextField
            label="Google Ads Conversion Label"
            value={config.googleAdsConversionLabel}
            onChange={(val) => patchConfig({ googleAdsConversionLabel: val })}
            placeholder="e.g. abc_123"
          />
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-gray-100 pt-4">
        <span className="text-xs text-ink-400">
          {updatedAt ? `Last saved: ${new Date(updatedAt).toLocaleString()}` : "Not configured yet"}
        </span>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? "Saving…" : "Save SEO & Tracking Settings"}
        </Button>
      </div>
    </section>
  );
}
