import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { DesignPackSamples } from "@/components/ai/DesignPackSamples";
import { MakerGuide } from "@/components/ai/MakerGuide";
import { designPackGenerationSummary, designPackOffer, designPackPrice } from "@/lib/ai/offer";
import { DesignPackBrief } from "./DesignPackBrief";
import styles from "./design-pack.module.css";

const description = `Preview the transparent pickguard PNG, original artwork, and printable reference PDF included in the ${designPackPrice} digital design pack.`;

export const metadata: Metadata = {
  title: "Custom Pickguard Design Pack",
  description,
  alternates: { canonical: "/design-pack/" },
  openGraph: { title: "Custom Pickguard Design Pack | GuitarCanvas", description, url: "/design-pack/" },
  twitter: { card: "summary", title: "Custom Pickguard Design Pack", description },
};

export default function DesignPackPage() {
  return (
    <main className={styles.page}>
      <Link className={styles.back} href="/"><ArrowLeft size={16} aria-hidden="true" /> AI designer</Link>
      <header className={styles.offer}>
        <div>
          <h1>AI pickguard <em>design pack</em></h1>
          <p className={styles.lead}>{designPackGenerationSummary} Download your chosen design’s digital files in a ZIP.</p>
        </div>
        <div className={styles.price}><strong>{designPackPrice}</strong><span>{designPackOffer.currency} · one-time price<br />6 AI images</span></div>
      </header>
      <DesignPackSamples />
      <MakerGuide />
      <DesignPackBrief />
    </main>
  );
}
