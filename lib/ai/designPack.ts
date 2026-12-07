import { getStickerBaseSize, type RenderedStickerTransform, type StickerTransform, type UploadedPhoto } from "../pickguard/geometry";
import { loadArtworkImage, normalizeArtworkPlacement } from "./artwork";
import { designStyles, type ArtworkPlacement } from "./contracts";
import { aiPickguardShapes } from "./pickguardOptions";
import { buildMakerGuideText } from "./makerGuide";

export type DesignPackDetails = {
  prompt: string;
  style: string;
  shape: string;
  layout: string;
  placement: ArtworkPlacement;
  designId: string;
  revision?: string;
};

export type DesignPackImage = { dataUrl: string; width: number; height: number };
export type PreparedDesignPack = DesignPackDetails & {
  artwork: DesignPackImage;
  guard: DesignPackImage;
  mockup?: DesignPackImage;
  artworkPreview?: DesignPackImage;
  guardPreview?: DesignPackImage;
  mockupPreview?: DesignPackImage;
};

export type DesignPackInput = DesignPackDetails & {
  artworkUrl: string;
  guard: UploadedPhoto;
  mockupDataUrl?: string;
};

export function decodeImageDataUrl(dataUrl: string): Uint8Array {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(dataUrl);
  if (!match) throw new Error("The design pack needs a PNG or JPEG image.");
  const decoded = atob(match[2]);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

export function buildDesignPackReadme(input: PreparedDesignPack): string {
  const placement = normalizeArtworkPlacement(input.placement);
  const labels = designPackLabels(input);
  return [
    "GUITARCANVAS - AI PICKGUARD DESIGN PACK",
    "",
    `Design: ${input.designId}`,
    `Style: ${labels.style}`,
    `Visual shape: ${labels.shape}`,
    `Pickup layout: ${labels.layout}`,
    ...(labels.note ? [`Shape notes: ${labels.note}`] : []),
    `Original artwork: ${input.artwork.width} x ${input.artwork.height} pixels`,
    "",
    "YOUR IDEA",
    input.prompt,
    ...(input.revision ? ["", "AI REVISION REQUEST", input.revision] : []),
    "",
    "FILES",
    "final-artwork.png - the standalone AI-generated artwork at its original pixel dimensions.",
    "pickguard-visual.png - transparent visual crop, with the chosen artwork placement and illustrative openings.",
    ...(input.mockup ? ["guitar-mockup.jpg - the visual mockup on your guitar photograph."] : []),
    "design-reference.pdf - a printable reference for the design and its placement.",
    "",
    "ARTWORK PLACEMENT",
    `Horizontal request: ${placement.x} of the preview canvas width`,
    `Vertical request: ${placement.y} of the preview canvas height`,
    `Zoom: ${placement.scale}x; rotation: ${placement.rotation} degrees`,
    "Panning is limited to keep the artwork covering the preview shape.",
    "",
    "USING YOUR DESIGN",
    "The PDF and transparent crop are visual references, not 1:1 fit-check templates, cutting paths, or drilling guides.",
    "These illustrative guitar and bass shapes do not establish compatibility with a particular instrument model or year.",
    "Before producing a sticker or a physical guard, ask your chosen maker to confirm the exact outline, hole positions, dimensions, bleed, color profile, resolution and file requirements.",
    "Give the maker final-artwork.png as the artwork source, plus the mockup and PDF to explain the intended placement.",
    "No physical pickguard, printing or manufacturing service is included.",
    "AI generated the artwork. Review the result before using it, and only supply reference images you have permission to use.",
    "",
    buildMakerGuideText({ shape: labels.shape, layout: labels.layout }),
    "",
    "GuitarCanvas | https://guitarcanvas.net/",
  ].join("\n");
}

function designPackLabels(input: DesignPackDetails) {
  const shape = aiPickguardShapes.find(shape => shape.id === input.shape);
  return {
    style: designStyles.find(style => style.id === input.style)?.label ?? input.style,
    shape: shape?.label ?? input.shape,
    layout: shape?.layouts.find(layout => layout.id === input.layout)?.label ?? input.layout,
    note: shape?.note,
  };
}

function pdfLabel(value: string, fallback: string) {
  const ascii = value.replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/·/g, "/");
  return /^[\x20-\x7E]*$/.test(ascii) ? ascii : fallback;
}

export async function buildDesignReferencePdf(input: PreparedDesignPack, options: { sampleTitle?: string; standalone?: boolean } = {}): Promise<Uint8Array> {
  const { jsPDF } = await import("jspdf");
  const labels = designPackLabels(input);
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  pdf.setProperties({ title: "GuitarCanvas AI design reference", subject: "Visual design and placement reference", author: "GuitarCanvas", creator: "GuitarCanvas" });

  function header(title: string, subtitle: string) {
    pdf.setFillColor(246, 245, 239);
    pdf.rect(0, 0, 210, 297, "F");
    pdf.setTextColor(33, 68, 53);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text("GUITARCANVAS", 16, 18);
    pdf.setDrawColor(188, 201, 189);
    pdf.line(16, 25, 194, 25);
    pdf.setFontSize(22);
    pdf.text(title, 16, 38);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(75, 83, 77);
    pdf.text(subtitle, 16, 47, { maxWidth: 178 });
  }

  function imageInBox(image: DesignPackImage, y: number, maxHeight: number) {
    const ratio = Math.min(178 / image.width, maxHeight / image.height);
    const width = image.width * ratio;
    const height = image.height * ratio;
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(16, y, 178, maxHeight, 2, 2, "F");
    pdf.addImage(image.dataUrl, image.dataUrl.startsWith("data:image/jpeg") ? "JPEG" : "PNG", (210 - width) / 2, y + (maxHeight - height) / 2, width, height);
  }

  function note(text: string, y: number) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(65, 72, 67);
    pdf.text(text, 16, y, { maxWidth: 178, lineHeightFactor: 1.35 });
  }

  header("Your final artwork", options.sampleTitle
    ? `${options.sampleTitle} / GuitarCanvas public sample illustration. The complete artwork is available as a PNG.`
    : options.standalone
      ? "AI-generated artwork. Download the original image separately from the designer."
      : "AI-generated artwork. The original PNG is included separately in this pack.");
  imageInBox(input.artworkPreview ?? input.artwork, 57, 174);
  note(`Original artwork: ${input.artwork.width} x ${input.artwork.height} pixels.`, 241);
  const style = pdfLabel(labels.style, "Custom direction").slice(0, 60);
  const styleNote = options.sampleTitle
    ? `Style: ${style}. Sample placement is shown on page 2.`
    : options.standalone
      ? `Style: ${style}. Your pickguard placement is shown on page 2.`
      : `Style: ${style}. Your full prompt${input.revision ? " and revision request are" : " is"} saved in README.txt.`;
  note(styleNote, 248);
  note("Use the original PNG when sharing the design with a maker. This PDF is sized to the page for convenient viewing.", 260);

  pdf.addPage();
  header("Pickguard placement", `${pdfLabel(labels.shape, "Custom visual shape")} / ${pdfLabel(labels.layout, "Custom pickup layout")}`);
  imageInBox(input.guardPreview ?? input.guard, 57, 174);
  const placement = normalizeArtworkPlacement(input.placement);
  note(`Artwork zoom: ${placement.scale.toFixed(2)}x. Rotation: ${placement.rotation.toFixed(0)} degrees.`, 241);
  note("The outline and openings illustrate the design. They have not been measured or verified against your guitar.", 250);
  note("Ask your maker to confirm the exact template, hole positions, dimensions, bleed, color profile and resolution before production.", 263);

  if (input.mockup) {
    pdf.addPage();
    header("On your guitar", "Your selected artwork, positioned on your guitar photograph.");
    imageInBox(input.mockupPreview ?? input.mockup, 57, 198);
    note("This photo mockup helps communicate appearance and placement. It does not establish the physical fit or printed color of a finished guard.", 265);
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setDrawColor(188, 201, 189);
    pdf.line(16, 281, 194, 281);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(33, 68, 53);
    pdf.text("VISUAL REFERENCE - NOT 1:1 / NOT FOR CUTTING OR DRILLING", 16, 287);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text("guitarcanvas.net", 16, 292);
    pdf.text(`${page} / ${pages}`, 194, 292, { align: "right" });
  }
  return new Uint8Array(pdf.output("arraybuffer"));
}

/** Pure packaging entry point: accepts prepared raster images, without DOM or downloads. */
export async function buildDesignPack(input: PreparedDesignPack): Promise<Uint8Array> {
  if (!input.artwork.dataUrl.startsWith("data:image/png;base64,") || !input.guard.dataUrl.startsWith("data:image/png;base64,")) {
    throw new Error("Prepare the artwork and transparent guard as PNG files before packaging.");
  }
  if (input.mockup && !input.mockup.dataUrl.startsWith("data:image/jpeg;base64,")) {
    throw new Error("Prepare the guitar mockup as a JPEG before packaging.");
  }
  for (const image of [input.artwork, input.guard, input.mockup, input.artworkPreview, input.guardPreview, input.mockupPreview]) {
    if (image && (![image.width, image.height].every((value) => Number.isFinite(value) && value > 0))) {
      throw new Error("Every design pack image needs valid pixel dimensions.");
    }
  }
  const { zipSync, strToU8 } = await import("fflate");
  const pdf = await buildDesignReferencePdf(input);
  const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = {
    "final-artwork.png": [decodeImageDataUrl(input.artwork.dataUrl), { level: 0 }],
    "pickguard-visual.png": [decodeImageDataUrl(input.guard.dataUrl), { level: 0 }],
    "design-reference.pdf": [pdf, { level: 0 }],
    "README.txt": [strToU8(buildDesignPackReadme(input)), { level: 6 }],
  };
  if (input.mockup) files["guitar-mockup.jpg"] = [decodeImageDataUrl(input.mockup.dataUrl), { level: 0 }];
  return zipSync(files);
}

function canvasFor(width: number, height: number) {
  if (width * height > 40_000_000) throw new Error("This image is too large to export in your browser.");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare the design pack.");
  return { canvas, context };
}

async function convertImage(url: string, format: "image/png" | "image/jpeg", maxEdge?: number): Promise<DesignPackImage> {
  const image = await loadArtworkImage(url);
  const ratio = maxEdge ? Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight)) : 1;
  const width = Math.max(1, Math.round(image.naturalWidth * ratio));
  const height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const { canvas, context } = canvasFor(width, height);
  if (format === "image/jpeg") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(image, 0, 0, width, height);
  return { dataUrl: canvas.toDataURL(format, 0.92), width, height };
}

export async function getMockupDataUrl({ photo, guard, stickerTransform }: {
  photo: UploadedPhoto;
  guard: UploadedPhoto;
  stickerTransform: StickerTransform | RenderedStickerTransform;
}): Promise<string> {
  const { canvas, context } = canvasFor(photo.width, photo.height);
  const guitarImage = await loadArtworkImage(photo.dataUrl);
  const guardImage = await loadArtworkImage(guard.dataUrl);
  const base = "width" in stickerTransform && "height" in stickerTransform
    ? { width: stickerTransform.width, height: stickerTransform.height }
    : getStickerBaseSize(guard, photo);
  context.fillStyle = "#111318";
  context.fillRect(0, 0, photo.width, photo.height);
  context.drawImage(guitarImage, 0, 0, photo.width, photo.height);
  context.save();
  context.translate(stickerTransform.x, stickerTransform.y);
  context.rotate(stickerTransform.rotation * Math.PI / 180);
  context.scale(stickerTransform.scale, stickerTransform.scale);
  context.shadowColor = "rgba(15, 23, 20, 0.28)";
  context.shadowBlur = Math.max(4, photo.width * 0.006);
  context.shadowOffsetY = Math.max(2, photo.height * 0.0025);
  context.drawImage(guardImage, -base.width / 2, -base.height / 2, base.width, base.height);
  context.restore();
  return canvas.toDataURL("image/jpeg", 0.94);
}

async function prepareDesignPack(input: DesignPackInput): Promise<PreparedDesignPack> {
  const artwork = await convertImage(input.artworkUrl, "image/png");
  const guard = input.guard;
  const mockup = input.mockupDataUrl ? await convertImage(input.mockupDataUrl, "image/jpeg") : undefined;
  return {
    ...input, artwork, guard, mockup,
    artworkPreview: await convertImage(artwork.dataUrl, "image/jpeg", 1400),
    guardPreview: await convertImage(guard.dataUrl, "image/png", 1400),
    mockupPreview: mockup ? await convertImage(mockup.dataUrl, "image/jpeg", 1600) : undefined,
  };
}

function downloadFile(bytes: Uint8Array, type: string, filename: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export async function downloadDesignPack(input: DesignPackInput): Promise<void> {
  const zip = await buildDesignPack(await prepareDesignPack(input));
  downloadFile(zip, "application/zip", "guitarcanvas-ai-design-pack.zip");
}

export async function downloadDesignReferencePdf(input: DesignPackInput): Promise<void> {
  const pdf = await buildDesignReferencePdf(await prepareDesignPack(input), { standalone: true });
  downloadFile(pdf, "application/pdf", "guitarcanvas-design-reference.pdf");
}
