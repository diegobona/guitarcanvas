import type { Metadata } from "next";
import { AiDesignStudio } from "@/components/ai/AiDesignStudio";
import { designPackPrice } from "@/lib/ai/offer";

const title = "Custom Guitar Pickguard Designer & Visualizer | GuitarCanvas";
const description = `Design a custom guitar pickguard with AI. Try finishes on your guitar photo and download files for your maker. Image packs start at ${designPackPrice}.`;

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export default function HomePage() {
  return <AiDesignStudio />;
}
