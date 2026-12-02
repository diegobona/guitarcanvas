import { designStyles, type AiDesign, type AiSession, type AiSessionResponse, type DesignStyle } from "./contracts";

export class DesignApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "DesignApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new DesignApiError("The design service returned an unexpected response. Refresh your saved session and try again.", 502);
}

function parseDesign(value: unknown): AiDesign {
  if (!isRecord(value) || typeof value.id !== "string" || !/^[a-f0-9-]{36}$/.test(value.id)
    || typeof value.slot !== "number" || !Number.isInteger(value.slot) || value.slot < 0 || value.slot > 3
    || !["pending", "complete", "failed"].includes(String(value.status))) invalidResponse();
  if (value.status !== "pending" && value.status !== "complete" && value.status !== "failed") invalidResponse();
  if (value.error !== undefined && typeof value.error !== "string") invalidResponse();
  if (value.imageUrl !== undefined && (typeof value.imageUrl !== "string" || value.imageUrl !== `/api/ai/artwork/${value.id}`)) invalidResponse();
  if (value.previewUrl !== undefined && value.previewUrl !== `/api/ai/artwork/${value.id}?preview=1`) invalidResponse();
  if (value.status === "complete" && typeof value.imageUrl !== "string") invalidResponse();
  return {
    id: value.id, slot: value.slot, status: value.status,
    ...(typeof value.imageUrl === "string" ? { imageUrl: value.imageUrl } : {}),
    ...(typeof value.previewUrl === "string" ? { previewUrl: value.previewUrl } : {}),
    ...(typeof value.error === "string" ? { error: value.error } : {}),
  };
}

function parseSession(value: unknown): AiSession {
  if (!isRecord(value) || typeof value.id !== "string" || !/^[a-f0-9-]{36}$/.test(value.id)
    || typeof value.prompt !== "string" || !Array.isArray(value.designs)
    || typeof value.expiresAt !== "number" || !Number.isFinite(value.expiresAt)) invalidResponse();
  const style = designStyles.find(item => item.id === value.style);
  if (!style || value.designs.length > 4) invalidResponse();
  const designs = value.designs.map(parseDesign);
  if (new Set(designs.map(design => design.slot)).size !== designs.length) invalidResponse();
  if (value.revisionSourceId !== undefined && typeof value.revisionSourceId !== "string") invalidResponse();
  if (value.revisionPrompt !== undefined && typeof value.revisionPrompt !== "string") invalidResponse();
  return {
    id: value.id, prompt: value.prompt, style: style.id, designs, expiresAt: value.expiresAt,
    ...(typeof value.revisionSourceId === "string" ? { revisionSourceId: value.revisionSourceId } : {}),
    ...(typeof value.revisionPrompt === "string" ? { revisionPrompt: value.revisionPrompt } : {}),
  };
}

function parseSessionResponse(value: unknown): AiSessionResponse {
  if (!isRecord(value) || typeof value.enabled !== "boolean") invalidResponse();
  if (value.message !== undefined && typeof value.message !== "string") invalidResponse();
  return {
    enabled: value.enabled,
    session: value.session === null ? null : parseSession(value.session),
    ...(typeof value.message === "string" ? { message: value.message } : {}),
  };
}

function parseDesignResponse(value: unknown): { design: AiDesign } {
  if (!isRecord(value)) invalidResponse();
  return { design: parseDesign(value.design) };
}

async function request<T>(path: string, parse: (value: unknown) => T, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 210_000);
  try {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new DesignApiError("AI design is not available here yet. Please try again later.", response.status);
    }
    const data: unknown = await response.json();
    if (!response.ok) {
      const failure = isRecord(data) ? data : {};
      const message = typeof failure.message === "string" ? failure.message : typeof failure.error === "string" && !/^[A-Z_]+$/.test(failure.error) ? failure.error : "The request could not be completed. Please try again.";
      throw new DesignApiError(message, response.status);
    }
    return parse(data);
  } catch (error) {
    if (error instanceof DesignApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new DesignApiError("This image is taking longer than expected. Check your saved session before trying again.", 408);
    }
    throw new DesignApiError("We could not reach the design service. Check your connection and refresh your saved session.", 0);
  } finally {
    window.clearTimeout(timeout);
  }
}

export const readAiSession = () => request("/api/ai/session", parseSessionResponse);
export const createAiSession = (body: { prompt: string; style: DesignStyle; referenceDataUrl?: string }) => request("/api/ai/session", parseSessionResponse, body);
export const generateAiConcept = (slot: number) => request("/api/ai/generate", parseDesignResponse, { slot });
export const reviseAiConcept = (sourceId: string, instruction: string) => request("/api/ai/revise", parseDesignResponse, { sourceId, instruction });

export async function prepareUpload(file: File, maxEdge: number) {
  if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Choose a JPG or PNG image.");
  if (file.size > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 50_000_000) {
      throw new Error("This image is too large. Export a smaller JPG or PNG and try again.");
    }
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    if (dataUrl.length > 3 * 1024 * 1024) throw new Error("This image is still too large. Please choose a smaller image.");
    return { dataUrl, name: file.name, width: canvas.width, height: canvas.height };
  } catch (error) {
    if (error instanceof Error && !(error instanceof DOMException)) throw error;
    throw new Error("This image could not be opened. Try another JPG or PNG.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
