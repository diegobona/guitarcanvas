import Link from "next/link";
import { designPackPrice } from "@/lib/ai/offer";
import styles from "./design-pack.module.css";

export function DesignPackBrief() {
  return <section className={styles.checkout} aria-labelledby="design-brief-title">
    <h2 id="design-brief-title">Create your pickguard design</h2>
    <p>{designPackPrice} once for 6 AI images. No subscription. Sign in with Google, then purchase securely with Stripe.</p>
    <Link className={styles.action} href="/">Open AI designer</Link>
    <p className={styles.footnote}>Your designs and remaining images are saved to your Google-linked account.</p>
  </section>;
}
