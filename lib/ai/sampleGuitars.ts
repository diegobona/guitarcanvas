import type { StickerTransform, UploadedPhoto } from "@/lib/pickguard/geometry";
import type { AiPickupLayout, AiPreviewShape } from "./pickguardOptions";

export type SampleGuitar = {
  id: string;
  label: string;
  shape: AiPreviewShape;
  layout: AiPickupLayout;
  photo: UploadedPhoto;
  defaultTransform: StickerTransform;
};

export const sampleGuitars: readonly SampleGuitar[] = [
  {
    id: "strat-sunburst",
    label: "Strat · Sunburst",
    shape: "strat",
    layout: "hss",
    photo: {
      dataUrl: "/images/sample-guitars/strat-sunburst.jpg",
      name: "sample-strat-sunburst.jpg",
      width: 1024,
      height: 1024,
    },
    defaultTransform: { x: 580, y: 425, scale: 1.18, rotation: 0 },
  },
  {
    id: "strat-white",
    label: "Strat · White",
    shape: "strat",
    layout: "sss",
    photo: {
      dataUrl: "/images/sample-guitars/strat-white.jpg",
      name: "sample-strat-white.jpg",
      width: 486,
      height: 626,
    },
    defaultTransform: { x: 280, y: 292, scale: 1.38, rotation: 0 },
  },
  {
    id: "tele-butterscotch",
    label: "Tele · Blonde",
    shape: "tele",
    layout: "tele",
    photo: {
      dataUrl: "/images/sample-guitars/tele-butterscotch.jpg",
      name: "sample-tele-butterscotch.jpg",
      width: 1200,
      height: 1200,
    },
    defaultTransform: { x: 666, y: 410, scale: 1.14, rotation: 0 },
  },
  {
    id: "sg-cherry",
    label: "SG · Cherry",
    shape: "sg-full",
    layout: "hh",
    photo: {
      dataUrl: "/images/sample-guitars/sg-cherry.jpg",
      name: "sample-sg-cherry.jpg",
      width: 1493,
      height: 2259,
    },
    defaultTransform: { x: 785, y: 970, scale: 1.56, rotation: 0 },
  },
  {
    id: "les-paul-sunburst",
    label: "Les Paul · Sunburst",
    shape: "les-paul",
    layout: "side-guard",
    photo: {
      dataUrl: "/images/sample-guitars/les-paul-sunburst.jpg",
      name: "sample-les-paul-sunburst.jpg",
      width: 1200,
      height: 1200,
    },
    defaultTransform: { x: 773, y: 468, scale: 0.44, rotation: 0 },
  },
  {
    id: "acoustic-spruce",
    label: "Acoustic · Spruce",
    shape: "acoustic-teardrop",
    layout: "acoustic-solid",
    photo: {
      dataUrl: "/images/sample-guitars/acoustic-spruce.jpg",
      name: "sample-acoustic-spruce.jpg",
      width: 1200,
      height: 1200,
    },
    defaultTransform: { x: 747, y: 550, scale: 0.47, rotation: 0 },
  },
];

export function getDefaultSampleGuitarId(shape: AiPreviewShape): string {
  if (shape.startsWith("acoustic-")) return "acoustic-spruce";
  if (shape.startsWith("tele")) return "tele-butterscotch";
  if (shape === "les-paul" || shape === "lp-junior" || shape === "es-335") return "les-paul-sunburst";
  if (shape === "sg-full" || shape === "sg-small") return "sg-cherry";
  return "strat-sunburst";
}

export function getSampleGuitar(id: string): SampleGuitar {
  return sampleGuitars.find((guitar) => guitar.id === id) ?? sampleGuitars[0];
}
