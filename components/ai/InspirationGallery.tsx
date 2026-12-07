"use client";

import { useState, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { inspirations, type Inspiration } from "@/lib/ai/inspiration";
import { getAiPickguardShape } from "@/lib/ai/pickguardOptions";
import sources from "@/lib/ai/inspiration-sources.json";
import styles from "./inspiration-gallery.module.css";

const families = ["All shapes", "Strat", "Tele", "Offset", "SG / Les Paul / ES", "Bass"];
const showArtworkCredits = false;
export function InspirationGallery({ onChoose, disabled }: { onChoose: (example: Inspiration) => void; disabled: boolean }) {
  const [family, setFamily] = useState("All shapes");
  const visible = inspirations.filter(item => family === "All shapes" || item.family === family);
  return <section className={styles.gallery} aria-labelledby="inspiration-title" id="inspiration">
    <div className={styles.heading}>
      <div><p className={styles.eyebrow}>A little inspiration</p><h2 id="inspiration-title">Find your next look.</h2></div>
      <p>From classic curves to offset shapes.<br />Choose a direction, then make it yours.</p>
    </div>
    <div className={styles.filters} role="group" aria-label="Filter inspiration by shape family">
      {families.map(name => <button type="button" key={name} aria-pressed={family === name} onClick={() => setFamily(name)}>{name}</button>)}
    </div>
    <p className={styles.count} aria-live="polite">{visible.length} design {visible.length === 1 ? "study" : "studies"}</p>
    <div className={styles.grid}>
      {visible.map(item => {
        const shape = getAiPickguardShape(item.shape);
        return <article key={item.shape} className={styles.card}>
          <button type="button" className={styles.choose} disabled={disabled} onClick={() => onChoose(item)} aria-label={`Try ${item.title} on ${shape.label}`}>
            <div className={styles.stage} style={{ "--stage-color": item.color } as CSSProperties}>
              <span className={styles.shape}>{shape.label}</span>
              <img src={`/inspiration/${item.shape}.webp`} alt={`${item.title} artwork on a ${shape.label} pickguard, showing its outline and pickup openings`} width={640} height={760} loading="lazy" decoding="async" />
            </div>
            <div className={styles.caption}><h3>{item.title}</h3><span>Try this direction <ArrowUpRight size={16} aria-hidden /></span></div>
          </button>
        </article>;
      })}
    </div>
    {showArtworkCredits && <div className={styles.footnote}>
      <p>Illustrative mockups using public-domain art. Not customer orders or cutting templates.</p>
      <details><summary>Artwork credits</summary><p>Art Institute of Chicago, open-access collection. Artwork cropped into GuitarCanvas preview shapes.</p>
        <ul>{Object.entries(sources).map(([id, source]) => <li key={id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a> — {source.artist}. Public domain / CC0.</li>)}</ul>
      </details>
    </div>}
  </section>;
}
