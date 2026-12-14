import Image from "next/image";
import { ArrowUpRight, Download } from "lucide-react";
import { designPackPrice } from "@/lib/ai/offer";
import type { PickguardFamily } from "@/lib/seo/pages";
import styles from "./design-pack-samples.module.css";

const artworkPath = "/samples/design-pack";
export const designPackSamplePath = (family?: PickguardFamily) => family === "Tele" ? `${artworkPath}/tele` : artworkPath;
const pdfPages = [
  { number: 1, title: "Final artwork" },
  { number: 2, title: "Pickguard placement" },
];

export function DesignPackSamples({ family }: { family?: PickguardFamily }) {
  const samplePath = designPackSamplePath(family);
  const pdfUrl = `${samplePath}/reference.pdf`;
  const shape = family === "Tele" ? "Telecaster-style" : "Strat-style";
  return (
    <section className={styles.samples} id="design-pack-samples" aria-labelledby="samples-title">
      <header className={styles.header}>
        <h2 id="samples-title" className={styles.title}>Inside the {designPackPrice} design pack</h2>
        <p>Explore the sample files for <em>Afterglow</em>, a sunset and ocean waves on a {shape} guard.</p>
      </header>

      <div className={styles.fileGrid}>
        <article className={styles.file}>
          <a
            className={styles.guardStage}
            href={`${samplePath}/pickguard.png`}
            aria-label="View the full-size transparent pickguard PNG sample"
          >
            <Image
              unoptimized
              src={`${samplePath}/pickguard.webp`}
              alt={`A sunset and waves clipped into a ${shape} pickguard with a transparent background and pickup openings.`}
              width={380}
              height={420}
              className={styles.guard}
            />
          </a>
          <div className={styles.fileInfo}>
            <h3>Transparent pickguard PNG</h3>
            <p>Place the shaped artwork over a guitar photo. The background and openings are transparent.</p>
            <a className={styles.action} href={`${samplePath}/pickguard.png`} download={family === "Tele" ? "guitarcanvas-sample-telecaster-pickguard.png" : "guitarcanvas-sample-pickguard.png"}>
              <Download size={16} aria-hidden="true" /> Download sample PNG
            </a>
          </div>
        </article>

        <article className={styles.file}>
          <div className={styles.pdfStage}>
            {pdfPages.map(({ number, title }) => (
              <a
                key={number}
                href={`${pdfUrl}#page=${number}`}
                className={styles.pagePreview}
                aria-label={`Open sample PDF at page ${number}, ${title}`}
              >
                <Image
                  unoptimized
                  src={`${number === 1 ? artworkPath : samplePath}/pdf-${number}.webp`}
                  alt=""
                  width={210}
                  height={297}
                  className={styles.sheet}
                />
                <span>{number} · {title}</span>
              </a>
            ))}
          </div>
          <div className={styles.fileInfo}>
            <h3>Printable reference PDF</h3>
            <p>Print the artwork and its placement on A4 to share with your maker. For visual reference only.</p>
            <a className={styles.action} href={pdfUrl}>
              Open sample PDF <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>

      <div className={styles.source}>
        <Image unoptimized src={`${artworkPath}/artwork.webp`} width={72} height={72} alt="Afterglow, the full square artwork." className={styles.swatch} />
        <div>
          <h3>Original artwork PNG</h3>
          <p>The full pattern before cropping, ready to share with your maker.</p>
        </div>
        <a className={styles.action} href={`${artworkPath}/artwork.png`} download="guitarcanvas-sample-artwork.png">
          <Download size={16} aria-hidden="true" /> Download artwork
        </a>
      </div>
      <p className={styles.footnote}>Add a guitar photo to include a JPG mockup. Your maker will need a measured template for cutting and drilling.</p>
    </section>
  );
}
