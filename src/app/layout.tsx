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

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = rootMetadata();

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [initialUser, footerContactInfo, siteIdentity] = await Promise.all([
    tryGetAuthenticatedUser(),
    getSiteFooterContactInfo(),
    getSiteIdentityInfo(),
  ]);

  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <AuthProvider initialUser={initialUser}>
          <ToastProvider>
            <CartProvider>
              <WishlistProvider>
                <StorefrontFrame footerContactInfo={footerContactInfo} siteIdentity={siteIdentity}>{children}</StorefrontFrame>
              </WishlistProvider>
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
