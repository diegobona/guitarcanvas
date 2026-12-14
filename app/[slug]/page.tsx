import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AiDesignStudio } from "@/components/ai/AiDesignStudio";
import { getSeoLandingPage, seoLandingPages } from "@/lib/seo/pages";

type LandingPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return seoLandingPages.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({
  params,
}: LandingPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = getSeoLandingPage(slug);

  if (!page) {
    return {};
  }

  return {
    title: page.title,
    description: page.description,
    keywords: page.keywords,
    alternates: {
      canonical: `/${page.slug}/`,
    },
    openGraph: {
      title: page.title,
      description: page.description,
      url: `/${page.slug}/`,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
    },
  };
}

export default async function SeoLandingPage({ params }: LandingPageProps) {
  const { slug } = await params;
  const page = getSeoLandingPage(slug);

  if (!page) {
    notFound();
  }

  if (page.family) {
    return <AiDesignStudio key={page.family} family={page.family} />;
  }

  return (
    <main className="seo-landing-page">
      <section className="seo-landing-hero">
        <p className="eyebrow">GuitarCanvas</p>
        <h1>{page.heading}</h1>
        <p>{page.intro}</p>
        <Link className="primary-link" href={page.toolHref}>
          Open the pickguard visualizer
        </Link>
      </section>

      <section className="seo-landing-grid" aria-label="What this tool helps with">
        {page.bullets.map((bullet) => (
          <article className="seo-landing-card" key={bullet}>
            <p>{bullet}</p>
          </article>
        ))}
      </section>

      <section className="seo-landing-note">
        <h2>Current export support</h2>
        <p>
          Current version exports visual mockups and print references only.
          CNC-ready templates and exact screw-hole cutting accuracy are not
          supported yet.
        </p>
      </section>
    </main>
  );
}
