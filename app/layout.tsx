import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import { APP_DESCRIPTION, APP_NAME, SITE_URL, THEME_COLOR } from "@/lib/config";
import { Header } from "@/components/layout/Header";
import { MobileNav } from "@/components/layout/MobileNav";
import { AccountBanners } from "@/components/layout/AccountBanners";
import { Notice } from "@/components/layout/Notice";
import { Footer } from "@/components/layout/Footer";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { ProblemReporter } from "@/components/reports/ProblemReporter";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  verification: { google: "V9ZR5a97e-VwB5JUz2K7R1ufiGXWJtnWRFjFFhhpN5g" },
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <SiteChrome>
          <Header />
          <Suspense fallback={null}>
            <AccountBanners />
          </Suspense>
          <Suspense fallback={null}>
            <Notice />
          </Suspense>
        </SiteChrome>
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteChrome>
          <Footer />
          <MobileNav />
        </SiteChrome>
        {modal}
        <ServiceWorkerRegister />
        <InstallPrompt />
        <ProblemReporter />
      </body>
    </html>
  );
}
