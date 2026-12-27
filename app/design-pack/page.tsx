import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { DesignPackSamples } from "@/components/ai/DesignPackSamples";
import { MakerGuide } from "@/components/ai/MakerGuide";
import { designPackPrice, designPacks, formatUsd, savingsPercent } from "@/lib/ai/offer";
import { DesignPackBrief } from "./DesignPackBrief";
import styles from "./design-pack.module.css";

const description = `Compare one-time AI image packs from ${designPackPrice}. Preview the transparent pickguard PNG, original artwork and printable reference PDF included with every pack.`;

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
          <h1>AI pickguard <em>design packs</em></h1>
          <p className={styles.lead}>Generate or refine one image at a time. Try different pickguard shapes and download your designs without using extra credits.</p>
        </div>
        <ul className={styles.packs} aria-label="One-time image packs">
          {designPacks.map(pack => {
            const savings = savingsPercent(pack);
            return (
              <li key={pack.id} className={pack.id === "pro" ? styles.bestValue : undefined}>
                <div className={styles.tier}>
                  <strong>{pack.name} · {pack.images} images</strong>
                  {savings > 0 && <span>Save {savings}% per image vs. Starter</span>}
                </div>
                <div className={styles.price}>
                  <strong>{formatUsd(pack.amountCents)}</strong>
                  <span>{formatUsd(pack.amountCents / pack.images)} per image</span>
                </div>
              </li>
            );
          })}
        </ul>
        <p className={styles.terms}>One-time purchase · No subscription · Credits never expire</p>
      </header>
      <DesignPackSamples />
      <MakerGuide />
      <DesignPackBrief />
    </main>
  );
}
