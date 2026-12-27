// Only the pack ID crosses the checkout boundary. The server sets amounts and credits.
export const designPacks = [
  { id: "starter", name: "Starter", amountCents: 990, images: 6, currency: "USD", lookupKey: "guitarcanvas_design_pack_usd_990_v1" },
  { id: "plus", name: "Plus", amountCents: 2990, images: 30, currency: "USD", lookupKey: "guitarcanvas_design_pack_usd_2990_v1" },
  { id: "pro", name: "Pro", amountCents: 4990, images: 75, currency: "USD", lookupKey: "guitarcanvas_design_pack_usd_4990_v1" },
] as const;

export type DesignPack = (typeof designPacks)[number];
export type DesignPackId = DesignPack["id"];
export const designPackOffer = designPacks[0];
export const formatUsd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
export function savingsPercent(pack: DesignPack) {
  const starterUnit = designPackOffer.amountCents / designPackOffer.images;
  return Math.round(100 * (1 - pack.amountCents / pack.images / starterUnit));
}
export const designPackPrice = formatUsd(designPackOffer.amountCents);
export const designPackImageCount = designPackOffer.images;
export const designPackGenerationSummary = "Choose 6, 30 or 75 AI images. Generate one at a time and change your prompt or style between images.";
