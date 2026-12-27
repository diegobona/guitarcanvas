import Link from "next/link";
import styles from "./design-pack.module.css";

export function DesignPackBrief() {
  return <section className={styles.checkout} aria-labelledby="design-brief-title">
    <h2 id="design-brief-title">Create your pickguard design</h2>
    <p>Sign in with Google, choose an image pack and pay once through Stripe. No subscription.</p>
    <Link className={styles.action} href="/">Open AI designer</Link>
    <p className={styles.footnote}>Your designs and remaining images are saved to your Google-linked account.</p>
  </section>;
}
