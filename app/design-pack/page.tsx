import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { DesignPackSamples } from "@/components/ai/DesignPackSamples";
import { DesignPackBrief } from "./DesignPackBrief";
import styles from "./design-pack.module.css";

const description = "Preview the transparent pickguard PNG, original artwork, and printable reference PDF included in the planned $19 digital design pack.";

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
      <header className={styles.offer}>
        <div>
          <h1>AI pickguard <em>design pack</em></h1>
          <p className={styles.lead}>Three AI designs, one revision of your favorite, and its digital files in a ZIP.</p>
        </div>
        <div className={styles.price}><strong>$19</strong><span>USD · one-time price<br />Coming soon</span></div>
      </header>
      <DesignPackSamples />
      <DesignPackBrief checkoutUrl={checkoutUrl} email={email} />
    </main>
  );
}
