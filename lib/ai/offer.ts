// Shared storefront and server-side purchase quantities. Payment access is verified server-side.
export const designPackOffer = {
  amountCents: 990,
  currency: "USD",
  images: 6,
} as const;

export const designPackPrice = `$${(designPackOffer.amountCents / 100).toFixed(2)}`;
export const designPackImageCount = designPackOffer.images;
export const designPackGenerationSummary = `${designPackImageCount} AI images, generated one at a time. Change your prompt or style before each generation.`;
