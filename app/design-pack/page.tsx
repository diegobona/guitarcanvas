import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";

import { DesignPackBrief } from "./DesignPackBrief";
import styles from "./design-pack.module.css";

const description = "Get three custom pickguard concepts, one revision, and the artwork for your favorite design. A one-time $19 digital design service.";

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
  ["Three design concepts", "Pick a direction based on your guitar, colors, and style."],
  ["One round of revisions", "Fine-tune the colors and details of your favorite."],
  ["Your final artwork", "Get the high-resolution design, a mockup on your guitar photo, and notes on color and placement."],
];

export default function DesignPackPage() {
  const ordersOpen = process.env.DESIGN_PACK_ORDERS_OPEN === "true";
  const checkoutUrl = ordersOpen ? checkoutAddress(process.env.NEXT_PUBLIC_DESIGN_PACK_CHECKOUT_URL) : null;
  const address = ordersOpen ? process.env.NEXT_PUBLIC_DESIGN_PACK_EMAIL?.trim() : undefined;
  const email = address && /^[^\s@<>,?&#%]+@[^\s@<>,?&#%]+\.[^\s@<>,?&#%]+$/.test(address) ? address : null;

  return (
    <main className={styles.page}>
      <Link className={styles.back} href="/#preview"><ArrowLeft size={16} aria-hidden="true" /> Free preview</Link>
      <div className={styles.columns}>
        <section aria-labelledby="design-pack-title" className={styles.offer}>
          <h1 id="design-pack-title">Custom pickguard<br /><em>design pack.</em></h1>
          <p className={styles.lead}>Turn an idea into artwork for your own guitar. Share a reference, choose a direction, and refine the details with a designer.</p>
          <div className={styles.price}><strong>$19</strong><span>USD · one-time payment</span></div>
          <ul className={styles.deliverables}>
            {deliverables.map(([title, detail]) => (
              <li key={title}>
                <Check size={17} strokeWidth={2.2} aria-hidden="true" />
                <div><strong>{title}</strong><p>{detail}</p></div>
              </li>
            ))}
          </ul>
          <p className={styles.scope}>Delivered digitally. Your mockup shows the artwork and its placement on your guitar.</p>
        </section>
        <DesignPackBrief checkoutUrl={checkoutUrl} email={email} />
      </div>
    </main>
  );
}
