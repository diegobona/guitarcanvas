import type { Metadata } from "next";

import { PickguardVisualizer } from "@/components/pickguard/PickguardVisualizer";

export const metadata: Metadata = {
  title:
    "AI Guitar Pickguard Visualizer | Custom Strat & Tele Pickguard Mockups",
  description:
    "Upload a guitar photo, preview custom guitar pickguard designs, and export Strat or Tele pickguard mockups and print references.",
  alternates: {
    canonical: "/pickguard-visualizer",
  },
};

export default function HomePage() {
  return <PickguardVisualizer />;
}
