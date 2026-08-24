import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import StorefrontFrame from "@/components/layout/StorefrontFrame";
import { CartProvider } from "@/components/cart/CartProvider";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { WishlistProvider } from "@/components/wishlist/WishlistProvider";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";
import { getSiteFooterContactInfo, getSiteIdentityInfo } from "@/lib/homepage/cmsSettings";
import { rootMetadata } from "@/lib/seo";
import { getSeoAndTrackingConfig } from "@/lib/seo/trackingSettings";
import { getThemeConfig, generateThemeCssVariables } from "@/lib/theme/themeSettings";
import GlobalTrackingScripts from "@/components/seo/GlobalTrackingScripts";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSeoAndTrackingConfig();
  return rootMetadata(config);
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [initialUser, footerContactInfo, siteIdentity, seoConfig, themeConfig] = await Promise.all([
    tryGetAuthenticatedUser(),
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
        <AuthProvider initialUser={initialUser}>
          <ToastProvider>
            <CartProvider>
              <WishlistProvider>
                <StorefrontFrame footerContactInfo={footerContactInfo} siteIdentity={siteIdentity}>
                  {children}
                </StorefrontFrame>
              </WishlistProvider>
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
