"use client";

import { useId } from "react";
import { ImagePlus } from "lucide-react";
import { getAiPickguardShape, getAiPickupLayout, type AiPickupLayout, type AiPreviewShape, type PickupOpening } from "@/lib/ai/pickguardOptions";
import styles from "./studio-guitar-mockup.module.css";

export type GuitarBodyFinish = "olympic-white" | "sunburst" | "jet-black" | "surf-green";

export const guitarBodyFinishes: readonly {
  id: GuitarBodyFinish;
  label: string;
  swatch: string;
}[] = [
  { id: "olympic-white", label: "Olympic White", swatch: "#f2eee2" },
  { id: "sunburst", label: "3-Tone Sunburst", swatch: "radial-gradient(circle at 48% 48%, #f0b23a 0%, #c84a20 52%, #24140d 100%)" },
  { id: "jet-black", label: "Jet Black", swatch: "#1f2326" },
  { id: "surf-green", label: "Surf Green", swatch: "#9ac7b6" },
];

export function hasStudioGuitarPreset(shape: AiPreviewShape): shape is "strat" | "tele" {
  return shape === "strat" || shape === "tele";
}

type PresetGeometry = {
  viewBox: string;
  guardX: number;
  guardY: number;
  neckX: number;
  neckWidth: number;
  neckBottomY: number;
  bodyPath: string;
  stringTopX: number;
  stringBottomX: number;
  stringTopY: number;
  stringBottomY: number;
  stringTopSpread: number;
  stringBottomSpread: number;
};

const presetGeometry: Record<"strat" | "tele", PresetGeometry> = {
  strat: {
    viewBox: "0 0 720 760",
    guardX: 218,
    guardY: 162,
    neckX: 292,
    neckWidth: 96,
    neckBottomY: 278,
    // Classic Stratocaster-inspired double-cutaway silhouette aligned to guard at (218, 162)
    bodyPath:
      "M 290 250 C 276 236 266 196 250 156 C 234 116 194 114 176 150 C 154 196 168 274 184 334 C 194 374 166 426 146 476 C 122 538 128 622 184 676 C 242 732 346 742 436 728 C 524 714 598 666 618 592 C 636 526 600 448 566 392 C 546 358 558 312 574 268 C 588 228 574 184 544 182 C 514 180 492 224 468 256 C 446 286 410 282 388 264 Z",
    stringTopX: 340,
    stringBottomX: 350,
    stringTopY: 0,
    stringBottomY: 598,
    stringTopSpread: 64,
    stringBottomSpread: 82,
  },
  tele: {
    viewBox: "0 0 720 720",
    guardX: 190,
    guardY: 176,
    neckX: 290,
    neckWidth: 94,
    neckBottomY: 238,
    // Classic Telecaster-inspired single-cutaway silhouette aligned to guard at (190, 176)
    bodyPath:
      "M 290 232 C 254 222 204 206 166 248 C 126 292 126 370 152 444 C 134 504 128 584 176 638 C 228 696 336 708 432 694 C 526 680 598 628 614 548 C 628 476 592 406 566 352 C 552 322 562 284 574 248 C 584 214 568 182 542 186 C 514 190 492 238 456 254 C 424 268 400 250 384 232 Z",
    stringTopX: 337,
    stringBottomX: 342,
    stringTopY: 0,
    stringBottomY: 486,
    stringTopSpread: 62,
    stringBottomSpread: 78,
  },
};

function renderPickup(opening: PickupOpening, key: string) {
  const [x, y, w, h, rotation = 0, radius = Math.min(12, h / 2)] = opening;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const isHumbucker = h >= 48;
  const isSoapbar = h >= 36 && h < 48;
  const poles = 6;
  const poleSpan = w * 0.68;
  const poleStart = -poleSpan / 2;

  return (
    <g key={key} transform={`translate(${cx} ${cy}) rotate(${rotation})`}>
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={radius}
        fill={isHumbucker ? "#d9dde0" : "#f5f1e4"}
        stroke="#4f5653"
        strokeWidth="1.6"
      />
      <rect
        x={-w / 2 + 2}
        y={-h / 2 + 2}
        width={w - 4}
        height={h - 4}
        rx={Math.max(2, radius - 2)}
        fill="none"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="1.1"
      />
      {isHumbucker ? (
        <>
          <line x1={-w / 2 + 6} y1={0} x2={w / 2 - 6} y2={0} stroke="rgba(40,46,48,0.22)" strokeWidth="1" />
          {Array.from({ length: poles }, (_, index) => {
            const px = poleStart + (poleSpan / (poles - 1)) * index;
            return (
              <g key={index}>
                <circle cx={px} cy={-h * 0.22} r={4.2} fill="#7e878b" stroke="#363c3e" strokeWidth="0.9" />
                <circle cx={px} cy={h * 0.22} r={4.2} fill="#a9b2b6" stroke="#363c3e" strokeWidth="0.9" />
              </g>
            );
          })}
        </>
      ) : (
        Array.from({ length: poles }, (_, index) => {
          const px = poleStart + (poleSpan / (poles - 1)) * index;
          return (
            <circle
              key={index}
              cx={px}
              cy={0}
              r={isSoapbar ? 4.3 : 3.8}
              fill="#8f979a"
              stroke="#3a4144"
              strokeWidth="0.9"
            />
          );
        })
      )}
      <circle cx={-w / 2 + 7} cy={0} r={2} fill="#70787b" />
      <circle cx={w / 2 - 7} cy={0} r={2} fill="#70787b" />
    </g>
  );
}

export function StudioGuitarMockup({
  shape,
  layout,
  guardUrl,
  finish,
  onFinishChange,
  onUploadPhoto,
  uploading,
  localLanguage,
}: {
  shape: "strat" | "tele";
  layout: AiPickupLayout;
  guardUrl?: string;
  finish: GuitarBodyFinish;
  onFinishChange: (finish: GuitarBodyFinish) => void;
  onUploadPhoto: () => void;
  uploading: boolean;
  localLanguage: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const spec = getAiPickguardShape(shape);
  const pickupLayout = getAiPickupLayout(shape, layout);
  const geo = presetGeometry[shape];

  const bodyFill =
    finish === "sunburst"
      ? `url(#sunburst-${uid})`
      : finish === "jet-black"
        ? `url(#black-${uid})`
        : finish === "surf-green"
          ? `url(#green-${uid})`
          : `url(#white-${uid})`;

  const strings = Array.from({ length: 6 }, (_, index) => {
    const t = index / 5 - 0.5;
    return {
      x1: geo.stringTopX + t * geo.stringTopSpread,
      x2: geo.stringBottomX + t * geo.stringBottomSpread,
      width: 1.15 + (5 - index) * 0.22,
    };
  });

  return (
    <div className={styles.wrap}>
      <div className={styles.stage}>
        <svg
          className={styles.svg}
          viewBox={geo.viewBox}
          role="img"
          aria-label={localLanguage ? `${spec.label} 标准吉他试装效果` : `${spec.label} pickguard preview on a studio guitar`}
        >
          <defs>
            <linearGradient id={`white-${uid}`} x1="18%" y1="12%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#faf7ee" />
              <stop offset="55%" stopColor="#efeade" />
              <stop offset="100%" stopColor="#dbd4c4" />
            </linearGradient>
            <radialGradient id={`sunburst-${uid}`} cx="50%" cy="56%" r="54%">
              <stop offset="0%" stopColor="#f3bc47" />
              <stop offset="44%" stopColor="#df8129" />
              <stop offset="72%" stopColor="#9c2918" />
              <stop offset="90%" stopColor="#35160e" />
              <stop offset="100%" stopColor="#1b0d09" />
            </radialGradient>
            <linearGradient id={`black-${uid}`} x1="15%" y1="10%" x2="85%" y2="92%">
              <stop offset="0%" stopColor="#33383c" />
              <stop offset="42%" stopColor="#191d20" />
              <stop offset="100%" stopColor="#0e1113" />
            </linearGradient>
            <linearGradient id={`green-${uid}`} x1="18%" y1="12%" x2="86%" y2="90%">
              <stop offset="0%" stopColor="#b5dccd" />
              <stop offset="55%" stopColor="#92c2b0" />
              <stop offset="100%" stopColor="#72a392" />
            </linearGradient>
            <linearGradient id={`neck-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#3c261c" />
              <stop offset="50%" stopColor="#523528" />
              <stop offset="100%" stopColor="#321f17" />
            </linearGradient>
            <linearGradient id={`gloss-${uid}`} x1="12%" y1="8%" x2="82%" y2="88%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
              <stop offset="32%" stopColor="rgba(255,255,255,0.04)" />
              <stop offset="68%" stopColor="rgba(0,0,0,0.06)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.12)" />
            </linearGradient>
            <filter id={`body-shadow-${uid}`} x="-12%" y="-10%" width="124%" height="124%">
              <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#15231d" floodOpacity="0.2" />
            </filter>
            <filter id={`guard-shadow-${uid}`} x="-6%" y="-6%" width="112%" height="112%">
              <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#101815" floodOpacity="0.28" />
            </filter>
            <clipPath id={`body-clip-${uid}`}>
              <path d={geo.bodyPath} />
            </clipPath>
          </defs>

          {/* Layer 1: Guitar body + neck */}
          <g filter={`url(#body-shadow-${uid})`}>
            <path d={geo.bodyPath} fill={bodyFill} stroke="rgba(20, 30, 26, 0.24)" strokeWidth="2.2" />
          </g>
          <path d={geo.bodyPath} fill={`url(#gloss-${uid})`} pointerEvents="none" />

          {/* Fretboard / neck */}
          <g>
            <rect x={geo.neckX} y={0} width={geo.neckWidth} height={geo.neckBottomY} rx={4} fill={`url(#neck-${uid})`} stroke="#2b1a13" strokeWidth="1.5" />
            {[38, 76, 112, 146, 178, 208, 236, 262].filter(y => y < geo.neckBottomY - 6).map(y => (
              <line key={y} x1={geo.neckX + 2} y1={y} x2={geo.neckX + geo.neckWidth - 2} y2={y} stroke="#c8c4b8" strokeWidth="2.2" />
            ))}
            {[57, 129, 193, 249].filter(y => y < geo.neckBottomY - 12).map(y => (
              <circle key={y} cx={geo.neckX + geo.neckWidth / 2} cy={y} r={5} fill="#ebe6d5" opacity="0.86" />
            ))}
          </g>

          {/* Layer 2: Pickguard artwork */}
          <g transform={`translate(${geo.guardX} ${geo.guardY})`} filter={`url(#guard-shadow-${uid})`}>
            {guardUrl ? (
              <image href={guardUrl} x={0} y={0} width={spec.width} height={spec.height} preserveAspectRatio="xMidYMid meet" />
            ) : (
              <path d={spec.edge} fill="#f4f1e6" stroke="#c8c2b2" strokeWidth="2" />
            )}
          </g>

          {/* Layer 3: Hardware & strings on top of pickguard */}
          <g transform={`translate(${geo.guardX} ${geo.guardY})`} pointerEvents="none">
            {pickupLayout.openings.map((opening, index) => renderPickup(opening, `pickup-${index}`))}

            {/* Pickguard screws */}
            {spec.screws.map(([sx, sy], index) => (
              <g key={`screw-${index}`}>
                <circle cx={sx} cy={sy} r={3.6} fill="#cfd4d6" stroke="#535c5e" strokeWidth="0.9" />
                <line x1={sx - 1.8} y1={sy} x2={sx + 1.8} y2={sy} stroke="#4a5254" strokeWidth="0.7" />
              </g>
            ))}

            {/* Strat knobs, 5-way switch, bridge & jack */}
            {shape === "strat" && (
              <>
                {spec.controls.map(([cx, cy], index) => (
                  <g key={`knob-${index}`}>
                    <circle cx={cx + 1.5} cy={cy + 3} r={22} fill="rgba(16, 22, 20, 0.22)" />
                    <circle cx={cx} cy={cy} r={21} fill="#f5f1e2" stroke="#9e9987" strokeWidth="1.5" />
                    <circle cx={cx} cy={cy} r={14.5} fill="#fbf8ee" stroke="#c9c4b2" strokeWidth="1.1" />
                    <text x={cx} y={cy + 3} textAnchor="middle" fontSize="6.5" fill="#8b8778" fontFamily="sans-serif">
                      {index === 0 ? "VOL" : "TONE"}
                    </text>
                  </g>
                ))}
                {/* 5-way switch */}
                <g transform="translate(274 334) rotate(-26)">
                  <rect x={-3} y={-22} width={6} height={44} rx={3} fill="#212625" />
                  <rect x={-5.5} y={-10} width={11} height={15} rx={3.5} fill="#f4efe0" stroke="#9a9584" strokeWidth="1.1" />
                </g>
                {/* Strat tremolo bridge */}
                <g transform="translate(66 410)">
                  <rect x={0} y={0} width={136} height={66} rx={6} fill="#cfd5d8" stroke="#626a6d" strokeWidth="1.6" />
                  {Array.from({ length: 6 }, (_, i) => (
                    <rect key={i} x={14 + i * 18.5} y={10} width={15} height={34} rx={2} fill="#e6eaec" stroke="#757e82" strokeWidth="1.1" />
                  ))}
                  <circle cx={124} cy={52} r={5} fill="#666f73" />
                </g>
                {/* Strat boat output jack */}
                <g transform="translate(276 512) rotate(-28)">
                  <ellipse cx={0} cy={0} rx={34} ry={14} fill="#d7dce0" stroke="#6f777a" strokeWidth="1.4" />
                  <ellipse cx={0} cy={0} rx={15} ry={6.5} fill="#444c4f" />
                </g>
              </>
            )}

            {/* Tele ashtray bridge + chrome control plate */}
            {shape === "tele" && (
              <>
                <g transform="translate(86 220)">
                  <rect x={0} y={0} width={138} height={126} rx={10} fill="#d5dbde" stroke="#5b6366" strokeWidth="1.8" />
                  <g transform="translate(69 44) rotate(-8)">
                    <rect x={-52} y={-16} width={104} height={32} rx={12} fill="#25292b" stroke="#111" strokeWidth="1.2" />
                    {Array.from({ length: 6 }, (_, i) => (
                      <circle key={i} cx={-35 + i * 14} cy={0} r={3.6} fill="#b5bcbf" />
                    ))}
                  </g>
                  {[24, 58, 92].map(bx => (
                    <rect key={bx} x={bx} y={84} width={22} height={16} rx={4} fill="#c8a24b" stroke="#7a5e22" strokeWidth="1.2" />
                  ))}
                </g>
                {/* Tele chrome control plate */}
                <g transform="translate(238 308) rotate(24)">
                  <rect x={0} y={-22} width={154} height={44} rx={22} fill="#d7dde0" stroke="#61696c" strokeWidth="1.6" />
                  <rect x={20} y={-6} width={30} height={12} rx={6} fill="#24292b" />
                  <circle cx={82} cy={0} r={16} fill="#c6cdd0" stroke="#5c6467" strokeWidth="1.5" />
                  <circle cx={124} cy={0} r={16} fill="#c6cdd0" stroke="#5c6467" strokeWidth="1.5" />
                </g>
              </>
            )}
          </g>

          {/* 6 Guitar Strings floating over neck, pickguard & pickups */}
          <g pointerEvents="none">
            {strings.map((s, index) => (
              <g key={`string-${index}`}>
                <line x1={s.x1 + 2} y1={geo.stringTopY} x2={s.x2 + 2} y2={geo.stringBottomY} stroke="rgba(12, 18, 16, 0.25)" strokeWidth={s.width + 1} />
                <line x1={s.x1} y1={geo.stringTopY} x2={s.x2} y2={geo.stringBottomY} stroke="#e7eaec" strokeWidth={s.width} opacity="0.88" />
              </g>
            ))}
          </g>
        </svg>
      </div>

      <div className={styles.controls}>
        <div className={styles.swatches} role="group" aria-label={localLanguage ? "选择吉他琴身颜色" : "Guitar body finish"}>
          <span>{localLanguage ? "琴身颜色" : "Body finish"}</span>
          {guitarBodyFinishes.map(option => (
            <button
              key={option.id}
              type="button"
              className={styles.swatch}
              aria-label={option.label}
              title={option.label}
              aria-pressed={finish === option.id}
              style={{ background: option.swatch }}
              onClick={() => onFinishChange(option.id)}
            />
          ))}
        </div>
        <button
          type="button"
          className={styles.uploadButton}
          disabled={uploading}
          onClick={onUploadPhoto}
        >
          <ImagePlus size={15} aria-hidden />
          {localLanguage ? "上传我的吉他照片" : uploading ? "Preparing…" : "Upload my own photo"}
        </button>
      </div>
    </div>
  );
}
