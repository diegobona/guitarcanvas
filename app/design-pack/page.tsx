import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";

import { DesignPackBrief } from "./DesignPackBrief";
import styles from "./design-pack.module.css";

const description = "Turn your prompt into three AI pickguard designs, refine your favorite, and download the digital files. Planned one-time price: $19. Coming soon.";

export const metadata: Metadata = {
  title: "Custom Pickguard Design Pack",
  description,
  alternates: { canonical: "/design-pack/" },
  openGraph: { title: "Custom Pickguard Design Pack | GuitarCanvas", description, url: "/design-pack/" },
  twitter: { card: "summary", title: "Custom Pickguard Design Pack", description },
};

function checkoutAddress(value?: string) {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

const deliverables = [
  ["Three AI-generated designs", "Write a prompt or add a reference. AI creates three original compositions to compare."],
  ["One AI refinement", "Choose a design and tell AI what to change in the artwork."],
  ["A downloadable digital pack", "Get the standalone artwork PNG, a transparent pickguard visual, a reference PDF, and a mockup when you add your guitar photo."],
];

export default function DesignPackPage() {
  // Reserve the launch settings until payment verification can grant generation access.
  const paymentFulfillmentReady = false;
  const ordersOpen = paymentFulfillmentReady && process.env.DESIGN_PACK_ORDERS_OPEN === "true";
  const checkoutUrl = ordersOpen ? checkoutAddress(process.env.NEXT_PUBLIC_DESIGN_PACK_CHECKOUT_URL) : null;
  const address = ordersOpen ? process.env.NEXT_PUBLIC_DESIGN_PACK_EMAIL?.trim() : undefined;
  const email = address && /^[^\s@<>,?&#%]+@[^\s@<>,?&#%]+\.[^\s@<>,?&#%]+$/.test(address) ? address : null;

  return (
    <main className={styles.page}>
      <Link className={styles.back} href="/#preview"><ArrowLeft size={16} aria-hidden="true" /> Free preview</Link>
      <div className={styles.columns}>
        <section aria-labelledby="design-pack-title" className={styles.offer}>
          <h1 id="design-pack-title">AI pickguard<br /><em>design pack.</em></h1>
          <p className={styles.lead}>Describe the pattern you want. AI creates the artwork; you choose your favorite.</p>
          <div className={styles.price}><strong>$19</strong><span>USD · planned one-time price · not on sale</span></div>
          <ul className={styles.deliverables}>
            {deliverables.map(([title, detail]) => (
              <li key={title}>
                <Check size={17} strokeWidth={2.2} aria-hidden="true" />
                <div><strong>{title}</strong><p>{detail}</p></div>
              </li>
            ))}
          </ul>
          <p className={styles.scope}>Digital files only. The PDF and pickguard visual help you review the design; they are not 1:1 cutting templates. Your chosen maker must confirm fit and printing specifications.</p>
          <p className={styles.scope}>AI generation requires a design pack. Sales are not open yet.</p>
        </section>
        <DesignPackBrief checkoutUrl={checkoutUrl} email={email} />
      </div>
    </main>
  );
}
