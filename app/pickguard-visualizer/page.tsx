import type { Metadata } from "next";
import { StudioPage, studioDescription } from "@/components/StudioPage";

const title = "Guitar Pickguard Visualizer | Custom Strat & Tele Pickguard Mockups";
const path = "/pickguard-visualizer";

export const metadata: Metadata = {
  title,
  description: studioDescription,
  alternates: { canonical: path },
  openGraph: { title, description: studioDescription, url: path, type: "website" },
  twitter: { card: "summary_large_image", title, description: studioDescription },
};

const application = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "GuitarCanvas Pickguard Studio",
  applicationCategory: "DesignApplication",
  operatingSystem: "Web",
  url: "https://guitarcanvas.net/pickguard-visualizer/",
  description: studioDescription,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

const previewQuestions = [
  ["Can I use my own Strat or Tele photo?", "Yes. Upload a front-facing guitar photo, choose a pickguard shape and finish, then adjust its size and position."],
  ["Can I use a mockup as a cutting template?", "Mockups show how a finish looks on your guitar. The exported images and PDFs are visual references. A cutting template requires verified dimensions and screw-hole positions."],
];

export default function PickguardVisualizerPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(application) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: previewQuestions.map(([name, text]) => ({
          "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text },
        })),
      }) }} />
      <StudioPage />
      <section className="preview-questions" aria-label="Preview questions">
        {previewQuestions.map(([question, answer]) => (
          <details key={question}><summary>{question}</summary><p>{answer}</p></details>
        ))}
      </section>
    </>
  );
}
