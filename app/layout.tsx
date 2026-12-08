import type { Metadata } from "next";
import Script from "next/script";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

import "./globals.css";
import "./studio.css";

const siteUrl = new URL(
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://guitarcanvas.net",
);

export const metadata: Metadata = {
  metadataBase: siteUrl,
  applicationName: "GuitarCanvas",
  title: {
    default: "GuitarCanvas | Guitar Pickguard Studio",
    template: "%s | GuitarCanvas",
  },
  description:
    "Design custom guitar pickguard mockups online. Upload a guitar photo, preview Strat and Tele pickguard ideas, and export visual references.",
  keywords: [
    "guitar pickguard visualizer",
    "custom guitar pickguard designer",
    "strat pickguard designer",
    "telecaster pickguard designer",
    "custom pickguard mockup",
  ],
  creator: "GuitarCanvas",
  publisher: "GuitarCanvas",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "GuitarCanvas",
    title: "GuitarCanvas | Guitar Pickguard Studio",
    description:
      "Explore pickguard finishes on a real guitar and save your own mockup.",
  },
  twitter: {
    card: "summary_large_image",
    title: "GuitarCanvas | Guitar Pickguard Studio",
    description:
      "Design custom guitar pickguard mockups online with guitar-photo previews and export references.",
  },
  robots: {
    index: true,
    follow: true,
  },
  other: {
    "saashub-verification": "bvnsyd128zcj",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Script src="https://www.pvuv.ai/f.js" strategy="afterInteractive" data-site="DDbZJjDM" data-api="https://in.pvuv.ai" />
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
