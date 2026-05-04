import type { GeneratedDesign } from "./patternGenerator";
import { parseViewBox, type PickguardTemplate } from "./templates";
import {
  getContainedPhotoFrame,
  getPickguardBaseSize,
  getStickerBaseSize,
  type PickguardTransform,
  type RenderedStickerTransform,
  type StickerTransform,
  type StringOverlay,
  type UploadedPhoto,
} from "./geometry";

type StringLine = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

type ExportStringOverlay = StringOverlay & {
  renderedLines?: StringLine[];
};

type SvgPackageInput = {
  template: PickguardTemplate;
  design: GeneratedDesign;
};

type MockupExportInput = SvgPackageInput & {
  photo: UploadedPhoto;
  transform: PickguardTransform;
  stringOverlay?: ExportStringOverlay;
};

type StickerMockupExportInput = {
  photo: UploadedPhoto;
  pickguardPhoto: UploadedPhoto;
  previewElement?: HTMLElement | null;
  stickerTransform: StickerTransform | RenderedStickerTransform;
  overlayDesign?: GeneratedDesign;
  stringOverlay?: ExportStringOverlay;
  template?: PickguardTemplate;
};

type PreviewExportInput = StickerMockupExportInput;

type StickerExportInput = {
  pickguardPhoto: UploadedPhoto;
  overlayDesign?: GeneratedDesign;
};

export function buildSvgPackage({ template, design }: SvgPackageInput) {
  const viewBox = parseViewBox(template.viewBox);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${template.widthMm}mm" height="${template.heightMm}mm" viewBox="${template.viewBox}">
  <title>${escapeXml(template.name)} pickguard design</title>
  <defs>
    <clipPath id="pickguard-clip">
      <path d="${escapeXml(template.outerPath)}"/>
    </clipPath>
  </defs>
  <image href="${escapeXml(design.imageDataUrl)}" x="${viewBox.minX}" y="${viewBox.minY}" width="${viewBox.width}" height="${viewBox.height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#pickguard-clip)"/>
  <path d="${escapeXml(template.outerPath)}" fill="none" stroke="#111111" stroke-width="8"/>
  ${template.holes
    .map(
      (hole) =>
        `<circle cx="${hole.x}" cy="${hole.y}" r="${hole.r}" fill="none" stroke="#111111" stroke-width="6"/>`,
    )
    .join("\n  ")}
</svg>`;
}

export function buildStickerSvgPackage({
  pickguardPhoto,
  overlayDesign,
}: StickerExportInput) {
  const patternSvg = overlayDesign
    ? `
  <defs>
    <mask id="uploaded-pickguard-alpha" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="${pickguardPhoto.width}" height="${pickguardPhoto.height}">
      <image href="${escapeXml(pickguardPhoto.dataUrl)}" x="0" y="0" width="${pickguardPhoto.width}" height="${pickguardPhoto.height}" preserveAspectRatio="xMidYMid meet"/>
    </mask>
  </defs>
  <image href="${escapeXml(overlayDesign.imageDataUrl)}" x="0" y="0" width="${pickguardPhoto.width}" height="${pickguardPhoto.height}" preserveAspectRatio="xMidYMid slice" opacity="0.82" style="mix-blend-mode:multiply" mask="url(#uploaded-pickguard-alpha)"/>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${pickguardPhoto.width}" height="${pickguardPhoto.height}" viewBox="0 0 ${pickguardPhoto.width} ${pickguardPhoto.height}">
  <title>${escapeXml(pickguardPhoto.name)} pickguard image</title>
  <image href="${escapeXml(pickguardPhoto.dataUrl)}" x="0" y="0" width="${pickguardPhoto.width}" height="${pickguardPhoto.height}" preserveAspectRatio="xMidYMid meet"/>
  ${patternSvg}
</svg>`;
}

export async function exportSvgPackage(input: PreviewExportInput) {
  const svg = input.previewElement
    ? await buildPreviewElementSvg(input)
    : buildPreviewSvg(input);
  downloadBlob(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
    "guitar-pickguard-preview.svg",
  );
}

export async function exportTransparentPng(input: PreviewExportInput) {
  const canvas = input.previewElement
    ? await renderPreviewElementToCanvas(input)
    : await renderPreviewToCanvas(input);
  downloadDataUrl(
    canvas.toDataURL("image/png"),
    "guitar-pickguard-preview.png",
  );
}

export async function exportMockupJpg(
  input: MockupExportInput | StickerMockupExportInput,
) {
  const canvas =
    "pickguardPhoto" in input
      ? input.previewElement
        ? await renderPreviewElementToCanvas(input)
        : await renderStickerMockupToCanvas(input)
      : await renderSvgToCanvas(
          buildMockupSvg(input),
          input.photo.width,
          input.photo.height,
          "#111318",
        );
  downloadDataUrl(
    canvas.toDataURL("image/jpeg", 0.92),
    "guitar-pickguard-mockup.jpg",
  );
}

async function renderStickerMockupToCanvas(input: PreviewExportInput) {
  return renderPreviewToCanvas(input);
}

async function renderPreviewToCanvas({
  photo,
  pickguardPhoto,
  overlayDesign,
  stickerTransform,
  stringOverlay,
}: PreviewExportInput) {
  const base = getPreviewStickerSize({ photo, pickguardPhoto, stickerTransform });
  const canvas = document.createElement("canvas");
  canvas.width = photo.width;
  canvas.height = photo.height;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas export is not available in this browser.");
  }

  const guitarImage = await loadImage(photo.dataUrl);
  context.fillStyle = "#111318";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(guitarImage, 0, 0, canvas.width, canvas.height);

  const stickerCanvas = await renderStickerToSizedCanvas({
    pickguardPhoto,
    overlayDesign,
    width: base.width,
    height: base.height,
  });

  context.save();
  context.translate(stickerTransform.x, stickerTransform.y);
  context.rotate(toRadians(stickerTransform.rotation));
  context.scale(stickerTransform.scale, stickerTransform.scale);
  context.drawImage(stickerCanvas, -base.width / 2, -base.height / 2);
  context.restore();

  if (stringOverlay) {
    drawStringOverlay(context, stringOverlay);
  }

  return canvas;
}

export async function exportPrintablePdf(input: PreviewExportInput) {
  const { jsPDF } = await import("jspdf");
  const canvas = input.previewElement
    ? await renderPreviewElementToCanvas(input)
    : await renderPreviewToCanvas(input);
  const orientation = canvas.width >= canvas.height ? "landscape" : "portrait";
  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
  });
  const png = canvas.toDataURL("image/png");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const maxWidth = pageWidth - 20;
  const maxHeight = pageHeight - 30;
  const scale = Math.min(maxWidth / canvas.width, maxHeight / canvas.height);
  const imageWidth = canvas.width * scale;
  const imageHeight = canvas.height * scale;

  pdf.addImage(
    png,
    "PNG",
    (pageWidth - imageWidth) / 2,
    8,
    imageWidth,
    imageHeight,
  );
  pdf.setFontSize(8);
  pdf.text(
    "Current version: visual print reference only. Not a CNC-ready manufacturing template.",
    10,
    pageHeight - 10,
    { maxWidth: pageWidth - 20 },
  );
  pdf.save("guitar-pickguard-print-reference.pdf");
}

export function buildPreviewSvg(input: PreviewExportInput) {
  const {
    photo,
    pickguardPhoto,
    overlayDesign,
    stickerTransform,
    stringOverlay,
  } = input;
  const base = getPreviewStickerSize(input);
  const overlaySvg = overlayDesign
    ? `
      <defs>
        <mask id="preview-pickguard-alpha" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="${base.width}" height="${base.height}">
          <image href="${escapeXml(pickguardPhoto.dataUrl)}" x="0" y="0" width="${base.width}" height="${base.height}" preserveAspectRatio="xMidYMid meet"/>
        </mask>
      </defs>
      <image href="${escapeXml(overlayDesign.imageDataUrl)}" x="0" y="0" width="${base.width}" height="${base.height}" preserveAspectRatio="xMidYMid slice" opacity="0.82" style="mix-blend-mode:multiply" mask="url(#preview-pickguard-alpha)"/>`
    : "";
  const stringsSvg = stringOverlay ? buildStringOverlaySvg(stringOverlay) : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${photo.width}" height="${photo.height}" viewBox="0 0 ${photo.width} ${photo.height}">
  <title>Guitar pickguard visual preview</title>
  <rect width="100%" height="100%" fill="#111318"/>
  <image href="${escapeXml(photo.dataUrl)}" x="0" y="0" width="${photo.width}" height="${photo.height}" preserveAspectRatio="xMidYMid meet"/>
  <g transform="translate(${stickerTransform.x} ${stickerTransform.y}) rotate(${stickerTransform.rotation}) scale(${stickerTransform.scale}) translate(${-base.width / 2} ${-base.height / 2})">
    <svg width="${base.width}" height="${base.height}" viewBox="0 0 ${base.width} ${base.height}">
      <image href="${escapeXml(pickguardPhoto.dataUrl)}" x="0" y="0" width="${base.width}" height="${base.height}" preserveAspectRatio="xMidYMid meet"/>
      ${overlaySvg}
    </svg>
  </g>
  ${stringsSvg}
</svg>`;
}

function getPreviewStickerSize({
  photo,
  pickguardPhoto,
  stickerTransform,
}: PreviewExportInput) {
  if (
    "width" in stickerTransform &&
    "height" in stickerTransform &&
    Number.isFinite(stickerTransform.width) &&
    Number.isFinite(stickerTransform.height)
  ) {
    return {
      width: stickerTransform.width,
      height: stickerTransform.height,
    };
  }

  return getStickerBaseSize(pickguardPhoto, photo);
}

async function buildPreviewElementSvg(input: PreviewExportInput) {
  const canvas = await renderPreviewElementToCanvas(input);
  const png = canvas.toDataURL("image/png");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${input.photo.width}" height="${input.photo.height}" viewBox="0 0 ${input.photo.width} ${input.photo.height}">
  <title>Guitar pickguard visual preview</title>
  <image href="${escapeXml(png)}" x="0" y="0" width="${input.photo.width}" height="${input.photo.height}" preserveAspectRatio="xMidYMid meet"/>
</svg>`;
}

async function renderPreviewElementToCanvas(input: PreviewExportInput) {
  const renderedStickerTransform =
    readRenderedStickerTransformFromPreview(input);
  const renderedStringOverlay = readRenderedStringOverlayFromPreview(input);

  return renderPreviewToCanvas({
    ...input,
    stickerTransform: renderedStickerTransform,
    stringOverlay: renderedStringOverlay,
  });
}

function readRenderedStickerTransformFromPreview(
  input: PreviewExportInput,
): StickerTransform | RenderedStickerTransform {
  const { photo, previewElement, stickerTransform } = input;
  const stickerElement = previewElement?.querySelector<HTMLElement>(
    ".pickguard-photo-overlay",
  );

  if (!previewElement || !stickerElement) {
    return stickerTransform;
  }

  const stageRect = previewElement.getBoundingClientRect();

  if (!stageRect.width || !stageRect.height) {
    return stickerTransform;
  }

  const photoFrame = getContainedPhotoFrame(
    { width: stageRect.width, height: stageRect.height },
    photo,
  );
  const leftPx = getCssPixel(stickerElement, "left");
  const topPx = getCssPixel(stickerElement, "top");
  const widthPx = getCssPixel(stickerElement, "width");
  const heightPx = getCssPixel(stickerElement, "height");

  if (
    leftPx === null ||
    topPx === null ||
    widthPx === null ||
    heightPx === null ||
    !photoFrame.ratio
  ) {
    return stickerTransform;
  }

  return {
    ...stickerTransform,
    x: (leftPx - photoFrame.x) / photoFrame.ratio,
    y: (topPx - photoFrame.y) / photoFrame.ratio,
    width: widthPx / photoFrame.ratio,
    height: heightPx / photoFrame.ratio,
  };
}

function readRenderedStringOverlayFromPreview(
  input: PreviewExportInput,
): ExportStringOverlay | undefined {
  const { photo, previewElement, stringOverlay } = input;

  if (!previewElement || !stringOverlay?.enabled) {
    return stringOverlay;
  }

  const stageRect = previewElement.getBoundingClientRect();

  if (!stageRect.width || !stageRect.height) {
    return stringOverlay;
  }

  const photoFrame = getContainedPhotoFrame(
    {
      width: previewElement.clientWidth || stageRect.width,
      height: previewElement.clientHeight || stageRect.height,
    },
    photo,
  );
  const renderedLines = readRenderedStringLinesFromPreview(
    previewElement,
    photoFrame,
  );

  if (renderedLines.length > 0) {
    return {
      ...stringOverlay,
      renderedLines,
    };
  }

  const startElement = previewElement.querySelector<HTMLElement>(
    ".string-handle-start",
  );
  const endElement = previewElement.querySelector<HTMLElement>(
    ".string-handle-end",
  );

  if (!startElement || !endElement) {
    return stringOverlay;
  }

  const start = getElementCenterInPhoto(
    startElement,
    stageRect,
    photoFrame,
    photo,
  );
  const end = getElementCenterInPhoto(
    endElement,
    stageRect,
    photoFrame,
    photo,
  );

  if (!start || !end) {
    return stringOverlay;
  }

  return {
    ...stringOverlay,
    start,
    end,
  };
}

function readRenderedStringLinesFromPreview(
  previewElement: HTMLElement,
  photoFrame: ReturnType<typeof getContainedPhotoFrame>,
): StringLine[] {
  if (!photoFrame.ratio) return [];

  const lineElements = Array.from(
    previewElement.querySelectorAll<SVGLineElement>(
      ".string-overlay .string-line",
    ),
  );

  return lineElements
    .map((lineElement) => {
      const x1 = readNumberAttribute(lineElement, "x1");
      const y1 = readNumberAttribute(lineElement, "y1");
      const x2 = readNumberAttribute(lineElement, "x2");
      const y2 = readNumberAttribute(lineElement, "y2");

      if (x1 === null || y1 === null || x2 === null || y2 === null) {
        return null;
      }

      const start = getStagePointInPhoto({ x: x1, y: y1 }, photoFrame);
      const end = getStagePointInPhoto({ x: x2, y: y2 }, photoFrame);

      return {
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y,
      };
    })
    .filter((line): line is StringLine => Boolean(line));
}

function getStagePointInPhoto(
  point: { x: number; y: number },
  photoFrame: ReturnType<typeof getContainedPhotoFrame>,
) {
  return {
    x: (point.x - photoFrame.x) / photoFrame.ratio,
    y: (point.y - photoFrame.y) / photoFrame.ratio,
  };
}

function getElementCenterInPhoto(
  element: HTMLElement,
  stageRect: DOMRect,
  photoFrame: ReturnType<typeof getContainedPhotoFrame>,
  photo: UploadedPhoto,
) {
  if (!photoFrame.ratio) return null;

  const elementRect = element.getBoundingClientRect();
  const centerX = elementRect.left + elementRect.width / 2 - stageRect.left;
  const centerY = elementRect.top + elementRect.height / 2 - stageRect.top;

  if (!Number.isFinite(centerX) || !Number.isFinite(centerY)) {
    return null;
  }

  return {
    x: clamp((centerX - photoFrame.x) / photoFrame.ratio, 0, photo.width),
    y: clamp((centerY - photoFrame.y) / photoFrame.ratio, 0, photo.height),
  };
}

function getCssPixel(
  element: HTMLElement,
  property: "left" | "top" | "width" | "height",
) {
  const inlineValue = element.style[property];
  const computedValue = window.getComputedStyle(element)[property];
  const value = Number.parseFloat(inlineValue || computedValue);

  return Number.isFinite(value) ? value : null;
}

function readNumberAttribute(element: SVGElement, attribute: string) {
  const value = Number.parseFloat(element.getAttribute(attribute) ?? "");

  return Number.isFinite(value) ? value : null;
}

function buildMockupSvg({
  template,
  design,
  photo,
  transform,
  stringOverlay,
}: MockupExportInput) {
  const base = getPickguardBaseSize(template, photo);
  const pickguardSvg = buildEmbeddedPickguardSvg({ template, design });
  const stringsSvg = stringOverlay ? buildStringOverlaySvg(stringOverlay) : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${photo.width}" height="${photo.height}" viewBox="0 0 ${photo.width} ${photo.height}">
  <rect width="100%" height="100%" fill="#111318"/>
  <image href="${escapeXml(photo.dataUrl)}" x="0" y="0" width="${photo.width}" height="${photo.height}" preserveAspectRatio="xMidYMid meet"/>
  <g transform="translate(${transform.x} ${transform.y}) rotate(${transform.rotation}) scale(${transform.scale}) translate(${-base.width / 2} ${-base.height / 2})">
    <svg width="${base.width}" height="${base.height}" viewBox="${template.viewBox}">
      ${pickguardSvg}
    </svg>
  </g>
  ${stringsSvg}
</svg>`;
}

export function buildEmbeddedPickguardSvg({ template, design }: SvgPackageInput) {
  const viewBox = parseViewBox(template.viewBox);

  return `
    <defs>
      <clipPath id="pickguard-clip">
        <path d="${escapeXml(template.outerPath)}"/>
      </clipPath>
    </defs>
    <image href="${escapeXml(design.imageDataUrl)}" x="${viewBox.minX}" y="${viewBox.minY}" width="${viewBox.width}" height="${viewBox.height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#pickguard-clip)"/>
    <path d="${escapeXml(template.outerPath)}" fill="none" stroke="rgba(255,255,255,0.86)" stroke-width="8"/>
    ${template.holes
      .map(
        (hole) =>
          `<circle cx="${hole.x}" cy="${hole.y}" r="${hole.r}" fill="rgba(255,255,255,0.62)" stroke="#161616" stroke-width="5"/>`,
      )
      .join("\n    ")}
  `;
}

export function buildStringOverlaySvg(overlay: ExportStringOverlay) {
  if (!overlay.enabled || overlay.count < 1) return "";

  const lines = getStringLines(overlay);
  const shadowWidth = overlay.width + 1.2;

  return `<g data-layer="strings-above-pickguard" opacity="${overlay.opacity}">
    ${lines
      .map(
        (line) =>
          `<line class="string-shadow" x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" stroke="#14110d" stroke-width="${shadowWidth}" stroke-linecap="round" opacity="0.54"/>`,
      )
      .join("\n    ")}
    ${lines
      .map(
        (line) =>
          `<line class="string-line" x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" stroke="#f3ead8" stroke-width="${overlay.width}" stroke-linecap="round"/>`,
      )
      .join("\n    ")}
  </g>`;
}

function getStringLines(overlay: ExportStringOverlay) {
  if (overlay.renderedLines?.length) {
    return overlay.renderedLines;
  }

  const dx = overlay.end.x - overlay.start.x;
  const dy = overlay.end.y - overlay.start.y;
  const length = Math.hypot(dx, dy) || 1;
  const unitX = dx / length;
  const unitY = dy / length;
  const normalX = -dy / length;
  const normalY = dx / length;
  const spacing = overlay.count > 1 ? overlay.spread / (overlay.count - 1) : 0;
  const extension = overlay.extension ?? 0;

  return Array.from({ length: overlay.count }, (_, index) => {
    const offset = (index - (overlay.count - 1) / 2) * spacing;

    return {
      x1: round(overlay.start.x + normalX * offset - unitX * extension),
      y1: round(overlay.start.y + normalY * offset - unitY * extension),
      x2: round(overlay.end.x + normalX * offset),
      y2: round(overlay.end.y + normalY * offset),
    };
  });
}

async function renderSvgToCanvas(
  svg: string,
  width: number,
  height: number,
  background?: string,
) {
  const image = await loadImage(svgToDataUrl(svg));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas export is not available in this browser.");
  }

  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function renderStickerToSizedCanvas({
  pickguardPhoto,
  overlayDesign,
  width,
  height,
}: StickerExportInput & { width: number; height: number }) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas export is not available in this browser.");
  }

  const pickguardImage = await loadImage(pickguardPhoto.dataUrl);
  context.drawImage(pickguardImage, 0, 0, canvas.width, canvas.height);

  if (overlayDesign) {
    const designImage = await loadImage(overlayDesign.imageDataUrl);
    context.save();
    context.globalAlpha = 0.82;
    context.globalCompositeOperation = "source-atop";
    drawImageCover(context, designImage, canvas.width, canvas.height);
    context.restore();
  }

  return canvas;
}

function drawStringOverlay(
  context: CanvasRenderingContext2D,
  overlay: ExportStringOverlay,
) {
  if (!overlay.enabled || overlay.count < 1) return;

  const lines = getStringLines(overlay);

  context.save();
  context.globalAlpha = overlay.opacity;
  context.lineCap = "round";

  for (const line of lines) {
    context.strokeStyle = "#14110d";
    context.lineWidth = overlay.width + 1.2;
    context.globalAlpha = overlay.opacity * 0.54;
    context.beginPath();
    context.moveTo(line.x1, line.y1);
    context.lineTo(line.x2, line.y2);
    context.stroke();
  }

  context.globalAlpha = overlay.opacity;
  context.strokeStyle = "#f3ead8";
  context.lineWidth = overlay.width;

  for (const line of lines) {
    context.beginPath();
    context.moveTo(line.x1, line.y1);
    context.lineTo(line.x2, line.y2);
    context.stroke();
  }

  context.restore();
}

function drawImageCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
) {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const scaledWidth = sourceWidth * scale;
  const scaledHeight = sourceHeight * scale;
  const x = (width - scaledWidth) / 2;
  const y = (height - scaledHeight) / 2;

  context.drawImage(image, x, y, scaledWidth, scaledHeight);
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load image for export."));
    image.src = src;
  });
}

function svgToDataUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}
