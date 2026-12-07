import type { UploadedPhoto } from "../pickguard/geometry";
import type { ArtworkPlacement } from "./contracts";
import { getAiPickguardShape, getAiPickupLayout, type AiPreviewShape, type AiPickupLayout } from "./pickguardOptions";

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

export function getArtworkPickupOpenings(shape: AiPreviewShape, layout: AiPickupLayout): number[][] {
  return getAiPickupLayout(shape, layout).openings.map((opening) => [...opening] as number[]);
}

// Browser-only decoded image cache: three concepts plus one revision. Do not retain
// uploaded guitar/data URLs here, and keep the full-resolution image count bounded.
const decodedArtwork = new Map<string, Promise<HTMLImageElement>>();
const renderedArtwork = new Map<string, UploadedPhoto>();
export type ArtworkRenderPurpose = "preview" | "mockup" | "thumbnail" | "export";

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
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  try {
    await Promise.race([
      image.decode(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          timedOut = true;
          image.src = "";
          reject(new Error("Artwork download timed out."));
        }, 60_000);
      }),
    ]);
  } catch {
    if (timedOut) throw new Error("The artwork took too long to load. Refresh your designs to try again.");
    throw new Error("The artwork could not be loaded. Refresh your designs and try again.");
  } finally {
    clearTimeout(timeout);
  }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("This artwork has no image dimensions.");
  return image;
}

export async function getArtworkGuard(
  shape: AiPreviewShape,
  imageUrl: string,
  placement: ArtworkPlacement,
  layout: AiPickupLayout,
  purpose: ArtworkRenderPurpose = "preview",
  signal?: AbortSignal,
  leftHanded = false,
): Promise<UploadedPhoto> {
  signal?.throwIfAborted();
  const key = JSON.stringify([imageUrl, shape, layout, normalizeArtworkPlacement(placement), purpose, leftHanded]);
  function cachedRender() {
    const cached = renderedArtwork.get(key);
    if (cached) {
      renderedArtwork.delete(key);
      renderedArtwork.set(key, cached);
    }
    return cached;
  }
  const cached = cachedRender();
  if (cached) return cached;
  const spec = getAiPickguardShape(shape);
  const image = await loadArtworkImage(imageUrl);
  signal?.throwIfAborted();
  // Concurrent main/thumbnail requests share the source decode; identical requests
  // also reuse a finished raster instead of encoding it repeatedly.
  const loaded = cachedRender();
  if (loaded) return loaded;
  const plan = getArtworkRenderPlan(spec, { width: image.naturalWidth, height: image.naturalHeight }, placement);
  const canvas = document.createElement("canvas");
  // Screen previews need far fewer pixels than the downloadable visual raster.
  const scale = purpose === "export" ? 4 : purpose === "thumbnail" ? 0.6 : 2;
  canvas.width = Math.round(spec.width * scale);
  canvas.height = Math.round(spec.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not create the pickguard preview.");
  context.scale(scale, scale);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  const outline = new Path2D(spec.edge);
  if (leftHanded) {
    context.translate(spec.width, 0);
    context.scale(-1, 1);
  }
  context.clip(outline);
  context.save();
  if (leftHanded) {
    context.scale(-1, 1);
    context.translate(-spec.width, 0);
  }
  context.translate(plan.centerX, plan.centerY);
  context.rotate(plan.rotation * Math.PI / 180);
  context.drawImage(image, -plan.width / 2, -plan.height / 2, plan.width, plan.height);
  context.restore();
  context.globalCompositeOperation = "destination-out";
  for (const [x, y, width, height, rotation = 0, radius = Math.min(12, height / 2)] of getArtworkPickupOpenings(shape, layout)) {
    context.save();
    context.translate(x + width / 2, y + height / 2);
    context.rotate(rotation * Math.PI / 180);
    context.beginPath();
    context.roundRect(-width / 2, -height / 2, width, height, radius);
    context.fill();
    context.restore();
  }
  const controlScale = purpose === "mockup" ? 2.2 : 1;
  for (const [x, y, radius] of [
    ...spec.controls.map(([cx, cy, cr]) => [cx, cy, Math.max(cr * controlScale, purpose === "mockup" ? 20 : cr)]),
    ...spec.screws.map(([sx, sy]) => [sx, sy, 2.25]),
  ]) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  const result = {
    dataUrl: purpose === "export" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/webp", 0.88),
    name: `AI ${shape} ${layout} pickguard visual`,
    width: canvas.width,
    height: canvas.height,
  };
  // Keep only small screen rasters. Full-resolution exports are generated on demand.
  if (purpose !== "export") {
    renderedArtwork.set(key, result);
    if (renderedArtwork.size > 16) renderedArtwork.delete(renderedArtwork.keys().next().value!);
  }
  return result;
}
