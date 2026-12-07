import type { Metadata } from "next";
import { AiDesignStudio } from "@/components/ai/AiDesignStudio";
import { designPackGenerationSummary, designPackPrice } from "@/lib/ai/offer";

const title = "AI Pickguard Designer";
const description = `Create custom pickguard artwork with AI. ${designPackPrice} once: ${designPackGenerationSummary} Download your digital design files. Sign in with Google to save your designs.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title: `${title} | GuitarCanvas`, description, url: "/", type: "website" },
  twitter: { card: "summary_large_image", title: `${title} | GuitarCanvas`, description },
};

export default function HomePage() {
  return <AiDesignStudio />;
}
