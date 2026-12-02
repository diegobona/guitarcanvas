import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { seoLandingPages } from "@/lib/seo/pages";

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
          <Link className="preview-nav-link" href="/#preview">Free preview</Link>
          <Link href="/ai-design/">AI design</Link>
          <Link className="pack-nav-link" href="/design-pack/">Design pack <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </nav>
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
      </nav>
    </footer>
  );
}
