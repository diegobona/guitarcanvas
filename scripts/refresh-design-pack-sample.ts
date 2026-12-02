// Run from the project root with `npx tsx scripts/refresh-design-pack-sample.ts`.
// Poppler's pdftoppm must be on PATH. The two public PNGs are the sample masters.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { buildDesignReferencePdf, type DesignPackImage } from "../lib/ai/designPack";

const directory = "public/samples/design-pack";
const renderDirectory = "build/sample-package";
const name = (file: string) => path.join(directory, file);

async function pdfImage(buffer: Buffer, format: "png" | "jpeg"): Promise<DesignPackImage> {
  const { width, height } = await sharp(buffer).metadata();
  return { width, height, dataUrl: `data:image/${format};base64,${buffer.toString("base64")}` };
}

async function refreshSample() {
  const source = await readFile(name("artwork.png"));
  const guard = await readFile(name("pickguard.png"));
  const artworkPreview = await sharp(source).resize({ width: 1400 }).jpeg({ mozjpeg: true, quality: 91 }).toBuffer();
  const guardPreview = await sharp(guard).resize({ height: 1400 }).png({ palette: true, dither: 0 }).toBuffer();
  const pdf = await buildDesignReferencePdf({
    designId: "afterglow-public-sample",
    prompt: "A coral sun above teal waves with fine gold contour lines.",
    style: "ocean", shape: "strat", layout: "sss",
    placement: { x: 0, y: 0, scale: 1, rotation: 0 },
    artwork: await pdfImage(source, "png"),
    guard: await pdfImage(guard, "png"),
    artworkPreview: await pdfImage(artworkPreview, "jpeg"),
    guardPreview: await pdfImage(guardPreview, "png"),
  }, { sampleTitle: "Afterglow" });

  await writeFile(name("reference.pdf"), pdf);
  await mkdir(renderDirectory, { recursive: true });
  const prefix = path.join(renderDirectory, "page");
  execFileSync("pdftoppm", ["-scale-to", "1150", "-png", name("reference.pdf"), prefix]);

  await Promise.all([
    sharp(source).resize({ width: 768 }).webp({ quality: 87, effort: 6 }).toFile(name("artwork.webp")),
    sharp(guard).resize({ height: 864 }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(name("pickguard.webp")),
    ...[1, 2].map(page => sharp(`${prefix}-${page}.png`).webp({ quality: 88, effort: 6 }).toFile(name(`pdf-${page}.webp`))),
  ]);
}

refreshSample().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
