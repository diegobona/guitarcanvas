import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { PickguardVisualizer } from "@/components/pickguard/PickguardVisualizer";
import { designPackGenerationSummary, designPackPrice } from "@/lib/ai/offer";

export const studioDescription =
  `Preview pickguard finishes on your guitar and describe your own AI artwork. Create 6 AI images for ${designPackPrice} and download your digital design files.`;

export function StudioPage() {
  return (
    <main className="studio-page" id="main">
      <header className="studio-intro">
        <div>
          <h1>The pickguard <em>studio.</em></h1>
          <p>Try a new finish on your guitar, or describe your own pattern in the AI designer.</p>
        </div>
        <a href="#preview" className="studio-jump" aria-label="Jump to free preview">
          Free preview <ArrowDownRight size={17} aria-hidden="true" />
        </a>
      </header>
      <PickguardVisualizer />
      <section className="studio-offer" aria-labelledby="offer-title">
        <div>
          <h2 id="offer-title">Your prompt. Your pickguard art.</h2>
          <p>{designPackGenerationSummary} Digital downloads included.</p>
          <p><Link href="/#design-pack-samples">{designPackPrice} per design pack</Link> · One-time purchase. No subscription.</p>
        </div>
        <Link href="/" className="offer-link">Describe your design <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </section>
    </main>
  );
}
