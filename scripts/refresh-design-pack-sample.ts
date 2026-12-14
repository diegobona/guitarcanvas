// Run from the project root with `npx tsx scripts/refresh-design-pack-sample.ts`.
// Pass --tele to render the Telecaster variant. Poppler's pdftoppm must be on PATH.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { buildDesignReferencePdf, type DesignPackImage } from "../lib/ai/designPack";
import { getAiPickguardShape, getAiPickupLayout } from "../lib/ai/pickguardOptions";

const masterDirectory = "public/samples/design-pack";
const telecaster = process.argv.includes("--tele");
const directory = telecaster ? path.join(masterDirectory, "tele") : masterDirectory;
const renderDirectory = telecaster ? "build/sample-package/tele" : "build/sample-package";
const name = (file: string) => path.join(directory, file);

async function pdfImage(buffer: Buffer, format: "png" | "jpeg"): Promise<DesignPackImage> {
  const { width, height } = await sharp(buffer).metadata();
  return { width, height, dataUrl: `data:image/${format};base64,${buffer.toString("base64")}` };
}

async function renderTelecasterGuard(artwork: Buffer) {
  const shape = getAiPickguardShape("tele");
  const layout = getAiPickupLayout(shape.id, shape.defaultLayout);
  const openings = layout.openings.map(([x, y, width, height, rotation = 0, radius = Math.min(12, height / 2)]) =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" transform="rotate(${rotation} ${x + width / 2} ${y + height / 2})"/>`);
  const holes = [
    ...openings,
    ...shape.controls.map(([x, y, radius]) => `<circle cx="${x}" cy="${y}" r="${radius}"/>`),
    ...shape.screws.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.25"/>`),
  ].join("");
  const { width, height } = shape;
  const mask = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${4 * width}" height="${4 * height}" viewBox="0 0 ${width} ${height}">
      <mask id="guard"><path d="${shape.edge}" fill="white"/><g fill="black">${holes}</g></mask>
      <rect width="${width}" height="${height}" fill="white" mask="url(#guard)"/>
    </svg>
  `);
  return sharp(artwork)
    .resize(4 * width, 4 * height, { fit: "cover" })
    .ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function refreshSample() {
  await mkdir(directory, { recursive: true });
  const source = await readFile(path.join(masterDirectory, "artwork.png"));
  const guard = telecaster ? await renderTelecasterGuard(source) : await readFile(name("pickguard.png"));
  if (telecaster) await writeFile(name("pickguard.png"), guard);
  const artworkPreview = await sharp(source).resize({ width: 1400 }).jpeg({ mozjpeg: true, quality: 91 }).toBuffer();
  const guardPreview = await sharp(guard).resize({ height: 1400 }).png({ palette: true, dither: 0 }).toBuffer();
  const pdf = await buildDesignReferencePdf({
    designId: "afterglow-public-sample",
    prompt: "A coral sun above teal waves with fine gold contour lines.",
    style: "ocean", shape: telecaster ? "tele" : "strat", layout: telecaster ? "tele" : "sss",
    placement: { x: 0, y: 0, scale: 1, rotation: 0 },
    artwork: await pdfImage(source, "png"),
    guard: await pdfImage(guard, "png"),
    artworkPreview: await pdfImage(artworkPreview, "jpeg"),
    guardPreview: await pdfImage(guardPreview, "png"),
  }, { sampleTitle: "Afterglow" });

  await writeFile(name("reference.pdf"), pdf);
  await mkdir(renderDirectory, { recursive: true });
  const prefix = path.join(renderDirectory, "page");
  execFileSync("pdftoppm", ["-f", telecaster ? "2" : "1", "-scale-to", "1150", "-png", name("reference.pdf"), prefix]);

  await Promise.all([
    ...(!telecaster ? [sharp(source).resize({ width: 768 }).webp({ quality: 87, effort: 6 }).toFile(name("artwork.webp"))] : []),
    sharp(guard).resize({ height: 864 }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(name("pickguard.webp")),
    ...(telecaster ? [2] : [1, 2]).map(page => sharp(`${prefix}-${page}.png`).webp({ quality: 88, effort: 6 }).toFile(name(`pdf-${page}.webp`))),
  ]);
}

refreshSample().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
