import type { Metadata } from "next";
import { AiDesignStudio } from "@/components/ai/AiDesignStudio";

export const metadata: Metadata = {
  title: "AI Pickguard Designer",
  description: "Write a prompt for custom pickguard artwork. The planned $19 AI design pack includes three concepts, one refinement, and digital files. Coming soon.",
  alternates: { canonical: "/ai-design/" },
};

export default function AiDesignPage() {
  return <AiDesignStudio />;
}
