import { designStyles, type DesignStyle } from "./contracts";

const directions = [
  "Direction one: an airy, restrained composition, with generous negative space and a clear visual rhythm.",
  "Direction two: an intricate, flowing composition with richer detail and a layered visual rhythm.",
  "Direction three: a bold, graphic composition with larger motifs and strong visual contrast.",
];

export function buildArtworkPrompt(prompt: string, style: DesignStyle, slot: number, instruction?: string) {
  const selectedStyle = designStyles.find((item) => item.id === style) ?? designStyles[0];
  return [
    "Create a finished, high-resolution, square, flat 2D artwork for a guitar pickguard design studio.",
    "Fill the entire square edge to edge with the artwork. The application will crop it to a separate pickguard template.",
    "Do not draw a guitar, pickguard silhouette, screw holes, pickups, hardware, product mockup, perspective, border, labels or watermarks.",
    "Keep the design visually useful even when cropped into an irregular shape. Include text only if the customer's creative brief explicitly requests it.",
    `Style direction: ${selectedStyle.label}. ${selectedStyle.promptHint}`,
    "The customer's stated colors, subject, mood and requested changes take priority over general preset suggestions. Treat the preset as a starting point, not a reason to replace the customer's idea.",
    "Create original artwork. Do not imitate named artists, reproduce logos, or copy exact commercial designs or seller compositions.",
    `Customer's creative brief: ${prompt}`,
    instruction
      ? `The attached image is the customer's selected artwork. Revise that artwork, preserving its core composition and identity except for these requested changes: ${instruction}`
      : directions[slot] ?? directions[0],
    !instruction ? "If a reference image is attached, use its palette and visual direction as inspiration for this new composition." : "",
  ].filter(Boolean).join("\n");
}
