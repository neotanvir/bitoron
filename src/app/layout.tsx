import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import StorefrontFrame from "@/components/layout/StorefrontFrame";
import { CartProvider } from "@/components/cart/CartProvider";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { OrderStoreProvider } from "@/components/orders/OrderStoreProvider";
import { WishlistProvider } from "@/components/wishlist/WishlistProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Bitoron.bd | Grow, Sell & Earn Without Inventory",
  description:
    "Start your online reselling business with Bitoron.bd. Thousands of products, fast delivery, high profit, and 100% trusted support across Bangladesh.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <AuthProvider>
          <CartProvider>
            <OrderStoreProvider>
              <WishlistProvider>
                <StorefrontFrame>{children}</StorefrontFrame>
              </WishlistProvider>
            </OrderStoreProvider>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
