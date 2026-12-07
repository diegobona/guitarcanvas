import Link from "next/link";
import { seoLandingPages } from "@/lib/seo/pages";
import { AccountMenu } from "./AccountMenu";

function Wordmark() {
  return (
    <Link href="/" className="brand-wordmark" aria-label="GuitarCanvas home">
      <span className="brand-pick" aria-hidden="true"><i /></span>
      GuitarCanvas
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Wordmark />
        <nav aria-label="Main navigation">
          <Link href="/">AI design</Link>
        </nav>
        <AccountMenu />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Wordmark />
      <nav aria-label="Pickguard design guides">
        {seoLandingPages.map(({ slug, heading }) => (
          <Link key={slug} href={`/${slug}/`}>{heading}</Link>
        ))}
        <Link href="/pickguard-visualizer/">Guitar Pickguard Visualizer</Link>
        <a href="mailto:zw83716@gmail.com">Contact: zw83716@gmail.com</a>
      </nav>
    </footer>
  );
}
