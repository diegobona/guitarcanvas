import type { ArtworkPlacement } from "./contracts";
import type { UploadedPhoto } from "@/lib/pickguard/geometry";
import type { AiPickupLayout, AiPreviewShape } from "./pickguardOptions";

export type SampleGuitarId = "strat-sunburst" | "tele-butterscotch";

export type SampleGuitarMaskBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SampleGuitar = {
  id: SampleGuitarId;
  label: string;
  shape: AiPreviewShape;
  layout: AiPickupLayout;
  leftHanded: false;
  photo: UploadedPhoto;
  maskUrl: string;
  foregroundUrl: string;
  maskBounds: SampleGuitarMaskBounds;
  defaultPlacement: ArtworkPlacement;
};

export const calibratedDefaultPlacement: ArtworkPlacement = {
  x: 0,
  y: 0,
  scale: 1.12,
  rotation: 0,
};

export const sampleGuitars: readonly SampleGuitar[] = [
  {
    id: "strat-sunburst",
    label: "Strat · Sunburst",
    shape: "strat",
    layout: "hss",
    leftHanded: false,
    photo: {
      dataUrl: "/images/sample-guitars/strat-sunburst.jpg",
      name: "sample-strat-sunburst.jpg",
      width: 1024,
      height: 1024,
    },
    maskUrl: "/images/sample-guitars/strat-sunburst-mask.webp",
    foregroundUrl: "/images/sample-guitars/strat-sunburst-fg.webp",
    maskBounds: { x: 323, y: 117, width: 556, height: 620 },
    defaultPlacement: calibratedDefaultPlacement,
  },
  {
    id: "tele-butterscotch",
    label: "Tele · Blonde",
    shape: "tele",
    layout: "tele",
    leftHanded: false,
    photo: {
      dataUrl: "/images/sample-guitars/tele-butterscotch.jpg",
      name: "sample-tele-butterscotch.jpg",
      width: 1200,
      height: 1200,
    },
    maskUrl: "/images/sample-guitars/tele-butterscotch-mask.webp",
    foregroundUrl: "/images/sample-guitars/tele-butterscotch-fg.webp",
    maskBounds: { x: 374, y: 157, width: 582, height: 506 },
    defaultPlacement: calibratedDefaultPlacement,
  },
];

export function getSampleGuitar(id: string): SampleGuitar {
  return sampleGuitars.find((guitar) => guitar.id === id) ?? sampleGuitars[0];
}

/** Exact match for shape, pickup layout, and right-handed orientation. */
export function findExactSampleGuitar(
  shape: AiPreviewShape,
  layout: AiPickupLayout,
  leftHanded: boolean,
): SampleGuitar | null {
  if (leftHanded) return null;
  return (
    sampleGuitars.find(
      (guitar) => guitar.shape === shape && guitar.layout === layout,
    ) ?? null
  );
}

/**
 * Shape-family match when entering the real-guitar view (e.g. syncing initial
 * right-handed Strat SSS to the calibrated Strat HSS studio guitar).
 * Returns null for shapes without a calibrated sample guitar or left-handed setups.
 */
export function findCalibratedSampleForShape(
  shape: AiPreviewShape,
  leftHanded: boolean,
): SampleGuitar | null {
  if (leftHanded) return null;
  return sampleGuitars.find((guitar) => guitar.shape === shape) ?? null;
}

export function createInitialSamplePlacements(): Record<
  SampleGuitarId,
  ArtworkPlacement
> {
  return {
    "strat-sunburst": { ...sampleGuitars[0].defaultPlacement },
    "tele-butterscotch": { ...sampleGuitars[1].defaultPlacement },
  };
}
