import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "AI Guitar Pickguard Visualizer",
  description:
    "Open GuitarCanvas to design custom guitar pickguard mockups, preview them on a guitar photo, and export visual references.",
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return (
    <main className="home-shell">
      <section className="home-panel">
        <p className="eyebrow">GuitarCanvas</p>
        <h1>AI Guitar Pickguard Visualizer</h1>
        <p>
          Upload your guitar photo, try custom pickguard designs, and export
          printable design files.
        </p>
        <Link className="primary-link" href="/pickguard-visualizer">
          Open visualizer
        </Link>
      </section>
    </main>
  );
}
