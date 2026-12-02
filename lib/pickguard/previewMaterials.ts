import type { UploadedPhoto } from "./geometry";

export const finishes = [
  { id: "tortoise", name: "Tortoiseshell" },
  { id: "pearl", name: "White Pearl" },
  { id: "mint", name: "Mint Green" },
  { id: "black", name: "Matte Black" },
] as const;

export type FinishId = (typeof finishes)[number]["id"];
export type PreviewShape = "strat" | "tele";

export const previewOutlines = {
  strat: {
    width: 400, height: 500,
    edge: "M34 57 Q27 53 26 65 C41 137 49 185 31 246 C14 299 -5 335 6 383 Q17 440 68 440 L67 421 Q67 414 75 413 L194 408 Q202 408 202 416 L203 431 C268 419 299 445 343 480 C368 498 394 505 398 483 C398 448 360 369 335 319 C303 256 296 228 317 159 C340 89 359 40 324 2 Q320 -2 318 15 C307 106 239 136 170 100 Q165 112 154 112 L84 115 Q71 115 70 105 L69 67 Z",
    pickups: [[63, 139, 128, 29], [67, 243, 128, 29], [70, 319, 128, 42]],
    controls: [[231,372,10], [301,405,10], [361,457,10]],
    screws: [[39,67], [325,24], [185,116], [320,129], [38,247], [12,336], [48,426], [214,421], [313,295], [359,380], [381,479]],
  },
  tele: {
    width: 400, height: 350,
    edge: "M84 48 Q67 47 61 60 C41 91 27 151 18 191 Q10 225 8 249 Q3 277 28 285 L79 291 L84 226 Q84 219 92 219 L218 219 Q226 219 226 228 L226 311 Q226 321 236 325 L270 342 Q288 350 300 340 L314 326 Q301 298 316 277 Q329 263 351 266 L382 271 C407 227 394 181 368 154 Q340 127 327 80 C321 57 324 35 322 21 Q320 4 309 13 C281 53 257 84 219 96 Q197 104 176 92 L173 64 Q172 57 165 57 L102 60 Q96 60 95 54 Z",
    pickups: [[101, 139, 119, 31]], controls: [],
    screws: [[75,66], [29,249], [72,270], [242,310], [289,329], [371,249], [350,155], [311,32]],
  },
};

const cachedGuards = new Map<string, Promise<UploadedPhoto>>();

export function getPreviewGuard(shape: PreviewShape, finish: FinishId) {
  const key = shape + "-" + finish;
  const cached = cachedGuards.get(key);
  if (cached) return cached;

  const request = renderGuard(shape, finish).catch((error) => {
    cachedGuards.delete(key);
    throw error;
  });
  cachedGuards.set(key, request);
  return request;
}

async function renderGuard(shape: PreviewShape, finish: FinishId): Promise<UploadedPhoto> {
  const spec = previewOutlines[shape];
  const texture = new Image();
  texture.src = "/images/studio/swatch-" + finish + ".webp";
  await texture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = spec.width * 2;
  canvas.height = spec.height * 2;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cannot render the pickguard preview.");
  context.scale(2, 2);
  const edge = new Path2D(spec.edge);
  context.clip(edge);
  const pattern = context.createPattern(texture, "repeat");
  if (!pattern) throw new Error("Cannot load this finish.");
  context.fillStyle = pattern;
  context.fillRect(0, 0, spec.width, spec.height);
  context.lineWidth = 4;
  context.strokeStyle = "#eee8db";
  context.stroke(edge);
  context.lineWidth = 1.2;
  context.strokeStyle = "#35332e";
  context.stroke(edge);
  // Keep the underlying pickups, knobs and screw locations visible through the mockup.
  context.globalCompositeOperation = "destination-out";
  for (const [x, y, width, height] of spec.pickups) {
    context.beginPath();
    context.roundRect(x, y, width, height, height * 0.48);
    context.fill();
  }
  const screwHoles = spec.screws.map(([x, y]) => [x, y, 2.25]);
  for (const [x, y, radius] of [...spec.controls, ...screwHoles]) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  return { dataUrl: canvas.toDataURL("image/png"), name: finish + " " + shape + " pickguard", width: canvas.width, height: canvas.height };
}
