import type { Metadata, Viewport } from "next";
import { Noto_Sans_Bengali, Noto_Serif_Bengali } from "next/font/google";

import { InstallPWA } from "@/components/InstallPWA";
import { StoryActivityHydrator } from "@/components/StoryActivityHydrator";
import { MobileNav } from "@/components/MobileNav";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ThemeProvider } from "@/components/ThemeProvider";
import { DEV_UNREGISTER_STALE_SERVICE_WORKER_SCRIPT } from "@/lib/chunk-load-error";
import "@/styles/globals.css";

const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], variable: "--font-bengali" });
const bengaliSerif = Noto_Serif_Bengali({
  subsets: ["bengali"],
  variable: "--font-bengali-serif",
  weight: ["400", "600", "700"],
});

const siteOrigin =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: "khatinews.com — Bangladesh multi-source news",
  description:
    "Compare Bangladeshi headlines across outlets. Bias signals, blindspots, and rumor flags — Ground News for BD.",
  openGraph: {
    type: "website",
    siteName: "khatinews.com",
  },
  twitter: {
    card: "summary_large_image",
  },
  applicationName: "khatinews.com",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "khatinews.com",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icon.svg" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="bn"
      className={`${bengali.variable} ${bengaliSerif.variable}`}
      suppressHydrationWarning
    >
      <head>
        {process.env.NODE_ENV === "development" ? (
          <script dangerouslySetInnerHTML={{ __html: DEV_UNREGISTER_STALE_SERVICE_WORKER_SCRIPT }} />
        ) : null}
      </head>
      <body className="min-h-screen overflow-x-hidden font-sans pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-0">
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("theme");if(t==="system")localStorage.setItem("theme","light")}catch(e){}`,
          }}
        />
        <ThemeProvider>
          <StoryActivityHydrator />
          <SiteHeader />
          <main className="site-shell site-main">{children}</main>
          <SiteFooter />
          <MobileNav />
          <InstallPWA />
        </ThemeProvider>
      </body>
    </html>
  );
}
