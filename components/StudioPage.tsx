import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { PickguardVisualizer } from "@/components/pickguard/PickguardVisualizer";

export const studioDescription =
  "Preview pickguard finishes on your guitar, create custom artwork with AI, and download a digital design pack.";

export function StudioPage() {
  return (
    <main className="studio-page" id="main">
      <header className="studio-intro">
        <div>
          <h1>The pickguard <em>studio.</em></h1>
          <p>Try a new finish on your guitar. Then turn your own idea into a pickguard design with AI.</p>
        </div>
        <a href="#preview" className="studio-jump" aria-label="Jump to free preview">
          Free preview <ArrowDownRight size={17} aria-hidden="true" />
        </a>
      </header>
      <PickguardVisualizer />
      <section className="studio-offer" aria-labelledby="offer-title">
        <div>
          <h2 id="offer-title">Your idea. Three AI directions.</h2>
          <p>Describe your style, compare three AI-generated designs, and refine your favorite. Download the artwork, your guitar mockup, and a reference PDF.</p>
          <p><Link href="/design-pack/">See the planned $19 design pack</Link> · Paid orders are not open.</p>
        </div>
        <Link href="/ai-design/" className="offer-link">Try AI design free <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </section>
    </main>
  );
}
