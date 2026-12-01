import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { PickguardVisualizer } from "@/components/pickguard/PickguardVisualizer";

export const studioDescription =
  "Try four pickguard finishes on the studio guitar, or upload your own photo and save a free mockup.";

export function StudioPage() {
  return (
    <main className="studio-page" id="main">
      <header className="studio-intro">
        <div>
          <h1>The pickguard <em>studio.</em></h1>
          <p>Try a new finish on our guitar, or upload a photo to see it on yours.</p>
        </div>
        <a href="#preview" className="studio-jump" aria-label="Jump to free preview">
          Free preview <ArrowDownRight size={17} aria-hidden="true" />
        </a>
      </header>
      <PickguardVisualizer />
      <section className="studio-offer" aria-labelledby="offer-title">
        <div>
          <h2 id="offer-title">A custom design for your guitar.</h2>
          <p>Get three original concepts, refine your favorite, and take home the artwork and a mockup on your guitar.</p>
        </div>
        <Link href="/design-pack/" className="offer-link">Explore the $19 design pack <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </section>
    </main>
  );
}
