import Link from "next/link";
import { seoLandingPages } from "@/lib/seo/pages";
import { AccountMenu } from "./AccountMenu";

function Wordmark() {
  return (
    <Link href="/" className="brand-wordmark" aria-label="GuitarCanvas home">
      <svg className="brand-pick" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#193F35" />
        <path d="M32 11C43.5 11 51.5 17.6 51.5 27.2C51.5 39.2 39.8 52.8 32 54.5C24.2 52.8 12.5 39.2 12.5 27.2C12.5 17.6 20.5 11 32 11Z" fill="#F4EDE0" />
        <path d="M14.5 32.5C21.5 25.5 28.5 35.5 35.5 29.5C41 24.8 45.5 21 51.2 22.8C50.6 26.8 49.4 30.8 47.4 34.8C42.5 34.4 38.6 36.8 34.4 40.4C27.2 46.5 20.2 39.2 16.2 36.5C15.4 35.2 14.9 33.9 14.5 32.5Z" fill="#D57A46" />
        <circle cx="32" cy="21" r="3.4" fill="#193F35" />
      </svg>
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
      <div className="site-footer-brand">
        <Wordmark />
        <a
          className="fazier-badge"
          href="https://fazier.com/launches/guitarcanvas.net"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            src="https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=light"
            width={250}
            alt="Fazier badge"
          />
        </a>
        <a
          className="fazier-badge"
          href="https://dang.ai"
          target="_blank"
          rel="dofollow noopener"
          style={{ display: "inline-block", textDecoration: "none" }}
        >
          <img
            src="https://assets.dang.ai/badges/dang-verified-dark.png"
            alt="Verified on DANG!"
            width={260}
            height={94}
            style={{ display: "block", maxWidth: "100%", border: 0, outline: "none", textDecoration: "none" }}
          />
        </a>
      </div>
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
