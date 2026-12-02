import type { Metadata } from "next";
import { AiDesignStudio } from "@/components/ai/AiDesignStudio";

export const metadata: Metadata = {
  title: "AI Pickguard Designer",
  description: "Create three AI pickguard artwork concepts, refine your favorite, and preview the design on your own guitar. Download your digital artwork and design reference.",
  alternates: { canonical: "/ai-design/" },
};

export default function AiDesignPage() {
  return <AiDesignStudio />;
}
