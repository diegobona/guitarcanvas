import type { Metadata } from "next";

import { PickguardVisualizer } from "@/components/pickguard/PickguardVisualizer";

export const metadata: Metadata = {
  title:
    "AI Guitar Pickguard Visualizer | Custom Strat & Tele Pickguard Mockups",
  description:
    "Upload a guitar photo, preview custom guitar pickguard designs, and export Strat or Tele pickguard mockups and print references.",
  keywords: [
    "AI guitar pickguard visualizer",
    "custom guitar pickguard designer",
    "guitar pickguard visualizer",
    "strat pickguard designer",
    "telecaster pickguard designer",
    "custom pickguard mockup",
  ],
  alternates: {
    canonical: "/pickguard-visualizer",
  },
  openGraph: {
    title:
      "AI Guitar Pickguard Visualizer | Custom Strat & Tele Pickguard Mockups",
    description:
      "Upload your guitar photo, place a custom pickguard image, adjust it in the editor, and export a mockup or print reference.",
    url: "/pickguard-visualizer",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title:
      "AI Guitar Pickguard Visualizer | Custom Strat & Tele Pickguard Mockups",
    description:
      "Preview custom guitar pickguards on your own guitar photo and export visual references.",
  },
};

export default function PickguardVisualizerPage() {
  return (
    <>
      <JsonLd data={webApplicationJsonLd} />
      <JsonLd data={faqJsonLd} />
      <PickguardVisualizer />
    </>
  );
}

function JsonLd({ data }: { data: object }) {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
      type="application/ld+json"
    />
  );
}

const webApplicationJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "GuitarCanvas AI Guitar Pickguard Visualizer",
  applicationCategory: "DesignApplication",
  operatingSystem: "Web",
  url: "https://guitarcanvas.net/pickguard-visualizer",
  description:
    "A browser-based guitar pickguard visualizer for custom pickguard mockups and print-reference exports.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  featureList: [
    "Upload a guitar photo",
    "Upload a standalone pickguard image",
    "Outline a pickguard from a full guitar photo",
    "Adjust pickguard scale and rotation",
    "Export visual mockups and print references",
  ],
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Can I preview a custom pickguard on my own guitar photo?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Upload a guitar photo, upload or cut out a pickguard image, then align it in the visual editor.",
      },
    },
    {
      "@type": "Question",
      name: "Does GuitarCanvas support Strat and Tele pickguard mockups?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. The visualizer is useful for Strat, Telecaster, and other guitar pickguard mockups when you have a suitable guitar photo and pickguard image.",
      },
    },
    {
      "@type": "Question",
      name: "Are exported files CNC-ready templates?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Current version exports visual mockups and print references only. CNC-ready templates and exact screw-hole cutting accuracy are not supported yet.",
      },
    },
  ],
};
