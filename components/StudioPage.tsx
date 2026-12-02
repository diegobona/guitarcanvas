import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { PickguardVisualizer } from "@/components/pickguard/PickguardVisualizer";

export const studioDescription =
  "Preview pickguard finishes on your guitar and describe your own AI artwork. The $19 digital design pack is coming soon.";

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
          <p>Tell AI what to draw. The design pack includes three designs, one AI refinement, and digital downloads.</p>
          <p><Link href="/design-pack/">$19 per design pack</Link> · Coming soon. AI generation requires purchase.</p>
        </div>
        <Link href="/ai-design/" className="offer-link">Describe your design <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </section>
    </main>
  );
}
