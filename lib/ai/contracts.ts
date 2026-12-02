export const designStyles = [
  { id: "custom", label: "Your own direction" },
  { id: "botanical", label: "Botanical" },
  { id: "japanese", label: "Japanese-inspired" },
  { id: "geometric", label: "Geometric" },
  { id: "psychedelic", label: "Psychedelic" },
  { id: "minimal", label: "Minimal" },
] as const;

export type DesignStyle = (typeof designStyles)[number]["id"];
export type AiDesign = {
  id: string;
  slot: number;
  status: "pending" | "complete" | "failed";
  imageUrl?: string;
  previewUrl?: string;
  error?: string;
};
export type AiSession = {
  id: string;
  prompt: string;
  style: DesignStyle;
  designs: AiDesign[];
  revisionSourceId?: string;
  revisionPrompt?: string;
  expiresAt: number;
};
export type AiSessionResponse = {
  enabled: boolean;
  session: AiSession | null;
  message?: string;
};
export type ArtworkPlacement = { x: number; y: number; scale: number; rotation: number };
export const defaultArtworkPlacement: ArtworkPlacement = { x: 0, y: 0, scale: 1, rotation: 0 };
export type PickupLayout = "sss" | "hss" | "hh" | "tele";
