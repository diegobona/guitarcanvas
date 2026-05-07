import type { Metadata } from "next";

import "./globals.css";

const siteUrl = new URL(
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://guitarcanvas.net",
);

export const metadata: Metadata = {
  metadataBase: siteUrl,
  applicationName: "GuitarCanvas",
  title: {
    default: "GuitarCanvas | AI Guitar Pickguard Visualizer",
    template: "%s | GuitarCanvas",
  },
  description:
    "Design custom guitar pickguard mockups online. Upload a guitar photo, preview Strat and Tele pickguard ideas, and export visual references.",
  keywords: [
    "guitar pickguard visualizer",
    "custom guitar pickguard designer",
    "strat pickguard designer",
    "telecaster pickguard designer",
    "AI guitar pickguard",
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
    title: "GuitarCanvas | AI Guitar Pickguard Visualizer",
    description:
      "Upload a guitar photo and preview custom pickguard mockups before you cut, print, or order a design.",
  },
  twitter: {
    card: "summary_large_image",
    title: "GuitarCanvas | AI Guitar Pickguard Visualizer",
    description:
      "Design custom guitar pickguard mockups online with guitar-photo previews and export references.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
