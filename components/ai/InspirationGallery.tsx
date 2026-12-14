"use client";

import { useState, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { getInspirationAnchorText, getInspirationHref, inspirations, type Inspiration } from "@/lib/ai/inspiration";
import { getAiPickguardShape } from "@/lib/ai/pickguardOptions";
import type { PickguardFamily } from "@/lib/seo/pages";
import sources from "@/lib/ai/inspiration-sources.json";
import styles from "./inspiration-gallery.module.css";

const families = ["All shapes", "Strat", "Tele", "Offset", "SG / Les Paul / ES", "Bass"];
const showArtworkCredits = false;
export function InspirationGallery({ onChoose, disabled, guitarFamily }: { onChoose: (example: Inspiration) => void; disabled: boolean; guitarFamily?: PickguardFamily }) {
  const [family, setFamily] = useState("All shapes");
  const activeFamily = guitarFamily ?? family;
  const visible = inspirations.filter(item => activeFamily === "All shapes" || item.family === activeFamily);
  return <section className={styles.gallery} aria-labelledby="inspiration-title" id="inspiration">
    <div className={styles.heading}>
      <div><p className={styles.eyebrow}>A little inspiration</p><h2 id="inspiration-title">Find your next look.</h2></div>
      <p>{!guitarFamily && <>From classic curves to offset shapes.<br /></>}Choose a direction, then make it yours.</p>
    </div>
    {!guitarFamily && <div className={styles.filters} role="group" aria-label="Filter inspiration by shape family">
      {families.map(name => <button type="button" key={name} aria-pressed={family === name} onClick={() => setFamily(name)}>{name}</button>)}
    </div>}
    <p className={styles.count} aria-live="polite">{visible.length} design {visible.length === 1 ? "study" : "studies"}</p>
    <div className={styles.grid}>
      {visible.map(item => {
        const shape = getAiPickguardShape(item.shape);
        const href = getInspirationHref(item);
        const anchorText = getInspirationAnchorText(item, shape.label);
        return <article key={item.shape} className={styles.card}>
          <div className={styles.stage} style={{ "--stage-color": item.color } as CSSProperties}>
            <span className={styles.shape} aria-hidden="true">{shape.label}</span>
            <img src={`/inspiration/${item.shape}.webp`} alt={`${item.title} artwork on a ${shape.label} pickguard, showing its outline and pickup openings`} width={640} height={760} loading="lazy" decoding="async" />
          </div>
          <div className={styles.caption}>
            <h3>
              <a
                className={styles.choose}
                href={href}
                aria-disabled={disabled || undefined}
                onClick={event => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                  event.preventDefault();
                  if (!disabled) onChoose(item);
                }}
              >
                {anchorText}
              </a>
            </h3>
            <span aria-hidden="true">Try this direction <ArrowUpRight size={16} aria-hidden /></span>
          </div>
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
