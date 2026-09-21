import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import StorefrontFrame from "@/components/layout/StorefrontFrame";
import { CartProvider } from "@/components/cart/CartProvider";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { WishlistProvider } from "@/components/wishlist/WishlistProvider";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { resolveViewerIdentity } from "@/lib/auth/serverAuth";
import { getSiteFooterContactInfo, getSiteIdentityInfo } from "@/lib/homepage/cmsSettings";
import { rootMetadata } from "@/lib/seo";
import { getSeoAndTrackingConfig } from "@/lib/seo/trackingSettings";
import { DEFAULT_THEME_CONFIG, getThemeConfig, generateThemeCssVariables } from "@/lib/theme/themeSettings";
import GlobalTrackingScripts from "@/components/seo/GlobalTrackingScripts";
import ServiceWorkerRegistrar from "@/components/pwa/ServiceWorkerRegistrar";
import { InstallPromptProvider } from "@/components/pwa/InstallPromptProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  // Not preloaded. The mono face is used only in a few non-landing spots
  // (coupon codes on the product page, order/dashboard IDs), never on the
  // homepage — yet a preload made every page fetch it at high priority,
  // competing with the LCP hero image on slow mobile links. It still loads,
  // on demand, wherever it is actually rendered (font-display: swap).
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSeoAndTrackingConfig();
  return rootMetadata(config);
}

/**
 * PWA Phase 2A. Previously there was no viewport export at all, so Next applied
 * its built-in default; `width`/`initialScale` are restated here verbatim so
 * declaring the export does not silently change mobile layout.
 *
 * `themeColor` colours the mobile browser chrome and the standalone title bar.
 * It uses the shipped default rather than `getThemeConfig()` on purpose: this
 * renders on every page, and an admin theme edit is not worth a database read
 * per request. The manifest — fetched once at install — does track the live
 * theme. Apple-specific metadata is deferred to Phase 2B, since it is only
 * useful alongside a real apple-touch-icon.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: DEFAULT_THEME_CONFIG.primaryColor,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [viewerIdentity, footerContactInfo, siteIdentity, seoConfig, themeConfig] = await Promise.all([
    // Resolved rather than merely fetched: the AuthProvider needs to know a
    // guest was CONFIRMED (not just "no user returned"), otherwise every
    // logged-out visitor re-asks the server the same question on mount.
    resolveViewerIdentity(),
    getSiteFooterContactInfo(),
    getSiteIdentityInfo(),
    getSeoAndTrackingConfig(),
    getThemeConfig(),
  ]);

  return (
    <html lang="en">
      <head>
        <style
          id="bitoron-theme-variables"
          dangerouslySetInnerHTML={{ __html: generateThemeCssVariables(themeConfig) }}
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <GlobalTrackingScripts config={seoConfig} />
        {/* PWA Phase 3: registers public/sw.js (scope "/") in production.
            Renders nothing; failures are swallowed — see the component. */}
        <ServiceWorkerRegistrar />
        <AuthProvider
          initialUser={viewerIdentity.status === "authenticated" ? viewerIdentity.user : null}
          initialAuthStatus={viewerIdentity.status}
        >
          <ToastProvider>
            <CartProvider>
              <WishlistProvider>
                {/* PWA install UX: captures beforeinstallprompt and drives the
                    mobile sheet + desktop header action. Renders no
                    device-specific markup on the server (no hydration
                    mismatch); all detection runs client-side post-mount. */}
                <InstallPromptProvider>
                  <StorefrontFrame footerContactInfo={footerContactInfo} siteIdentity={siteIdentity}>
                    {children}
                  </StorefrontFrame>
                </InstallPromptProvider>
              </WishlistProvider>
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
