import type { Metadata } from "next";
import { StudioPage, studioDescription } from "@/components/StudioPage";

export const metadata: Metadata = {
  title: "Guitar Pickguard Visualizer | Free Pickguard Studio",
  description: studioDescription,
  alternates: { canonical: "/pickguard-visualizer" },
};

export default StudioPage;
