import type { UploadedPhoto } from "../pickguard/geometry";
import { previewOutlines, type PreviewShape } from "../pickguard/previewMaterials";
import type { ArtworkPlacement, PickupLayout } from "./contracts";

type Bounds = { width: number; height: number };
export type ArtworkRenderPlan = Bounds & {
  centerX: number;
  centerY: number;
  rotation: number;
};

function finite(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeArtworkPlacement(value: ArtworkPlacement): ArtworkPlacement {
  return {
    x: clamp(finite(value.x, 0), -0.5, 0.5),
    y: clamp(finite(value.y, 0), -0.5, 0.5),
    scale: clamp(finite(value.scale, 1), 1, 3),
    rotation: ((finite(value.rotation, 0) % 360) + 360) % 360,
  };
}

/** Cover the entire guard even when rotating or moving a square source image. */
export function getArtworkRenderPlan(
  viewport: Bounds,
  source: Bounds,
  placement: ArtworkPlacement,
): ArtworkRenderPlan {
  if (![viewport.width, viewport.height, source.width, source.height].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error("Artwork and preview dimensions must be positive.");
  }
  const safe = normalizeArtworkPlacement(placement);
  const angle = safe.rotation * Math.PI / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const requiredWidth = Math.abs(cosine) * viewport.width + Math.abs(sine) * viewport.height;
  const requiredHeight = Math.abs(sine) * viewport.width + Math.abs(cosine) * viewport.height;
  const cover = Math.max(requiredWidth / source.width, requiredHeight / source.height) * safe.scale;
  const width = source.width * cover;
  const height = source.height * cover;
  const requestedX = safe.x * viewport.width;
  const requestedY = safe.y * viewport.height;
  // Limit panning in the rotated image coordinate system, keeping empty corners out.
  const localX = clamp(cosine * requestedX + sine * requestedY, -(width - requiredWidth) / 2, (width - requiredWidth) / 2);
  const localY = clamp(-sine * requestedX + cosine * requestedY, -(height - requiredHeight) / 2, (height - requiredHeight) / 2);
  return {
    width,
    height,
    centerX: viewport.width / 2 + cosine * localX - sine * localY,
    centerY: viewport.height / 2 + sine * localX + cosine * localY,
    rotation: safe.rotation,
  };
}

export function getArtworkPickupOpenings(shape: PreviewShape, layout: PickupLayout): number[][] {
  if (shape === "tele") return previewOutlines.tele.pickups.map((opening) => [...opening]);
  if (layout === "hh") return [[60, 128, 136, 60], [66, 309, 136, 60]];
  if (layout === "hss") return [[63, 139, 128, 29], [67, 243, 128, 29], [66, 309, 136, 60]];
  return previewOutlines.strat.pickups.map((opening) => [...opening]);
}

// Browser-only decoded image cache: three concepts plus one revision. Do not retain
// uploaded guitar/data URLs here, and keep the full-resolution image count bounded.
const decodedArtwork = new Map<string, Promise<HTMLImageElement>>();

export function loadArtworkImage(url: string): Promise<HTMLImageElement> {
  if (url.startsWith("data:") || url.startsWith("blob:")) return decodeArtworkImage(url);
  const cached = decodedArtwork.get(url);
  if (cached) {
    decodedArtwork.delete(url);
    decodedArtwork.set(url, cached);
    return cached;
  }
  const pending = decodeArtworkImage(url).catch((error) => {
    if (decodedArtwork.get(url) === pending) decodedArtwork.delete(url);
    throw error;
  });
  decodedArtwork.set(url, pending);
  if (decodedArtwork.size > 4) decodedArtwork.delete(decodedArtwork.keys().next().value!);
  return pending;
}

async function decodeArtworkImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = "async";
  // Generated art is served on this origin. CORS is required for optional external art.
  if (!url.startsWith("data:") && !url.startsWith("blob:")) image.crossOrigin = "anonymous";
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error("The artwork could not be loaded. Refresh your designs and try again.");
  }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("This artwork has no image dimensions.");
  return image;
}

export async function getArtworkGuard(
  shape: PreviewShape,
  imageUrl: string,
  placement: ArtworkPlacement,
  layout: PickupLayout,
): Promise<UploadedPhoto> {
  const spec = previewOutlines[shape];
  const image = await loadArtworkImage(imageUrl);
  const plan = getArtworkRenderPlan(spec, { width: image.naturalWidth, height: image.naturalHeight }, placement);
  const canvas = document.createElement("canvas");
  // This is a visual raster, not a millimetre template or a cutting path.
  canvas.width = spec.width * 4;
  canvas.height = spec.height * 4;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not create the pickguard preview.");
  context.scale(4, 4);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  const outline = new Path2D(spec.edge);
  context.clip(outline);
  context.save();
  context.translate(plan.centerX, plan.centerY);
  context.rotate(plan.rotation * Math.PI / 180);
  context.drawImage(image, -plan.width / 2, -plan.height / 2, plan.width, plan.height);
  context.restore();
  context.globalCompositeOperation = "destination-out";
  for (const [x, y, width, height] of getArtworkPickupOpenings(shape, layout)) {
    context.beginPath();
    context.roundRect(x, y, width, height, Math.min(12, height / 2));
    context.fill();
  }
  for (const [x, y, radius] of [...spec.controls, ...spec.screws.map(([x, y]) => [x, y, 2.25])]) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  return {
    dataUrl: canvas.toDataURL("image/png"),
    name: `AI ${shape} ${layout} pickguard visual`,
    width: canvas.width,
    height: canvas.height,
  };
}
