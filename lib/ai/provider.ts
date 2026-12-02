type ImageMime = "image/png" | "image/jpeg" | "image/webp";
type ProviderErrorCode =
  | "NOT_CONFIGURED"
  | "INVALID_CONFIGURATION"
  | "INVALID_INPUT"
  | "UPSTREAM_ERROR"
  | "INVALID_RESPONSE"
  | "BLOCKED"
  | "OUTPUT_TOO_LARGE"
  | "TIMEOUT";

/** Only a fixed error code crosses the provider boundary; never its response text. */
export class ProviderError extends Error {
  constructor(public readonly code: ProviderErrorCode) {
    super(code);
    this.name = "ProviderError";
  }
}

const MODEL = "nano-banana-2";
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_RESPONSE_BYTES = 32 * 1024 * 1024;
// A revision must accept any complete image produced by this adapter.
const MAX_REFERENCE_BYTES = MAX_IMAGE_BYTES;
const mimeTypes: readonly string[] = ["image/png", "image/jpeg", "image/webp"];

export type ArtworkResult = { bytes: Uint8Array; mimeType: ImageMime };
export type ArtworkRequest = {
  apiKey: string;
  baseUrl: string;
  prompt: string;
  reference?: { mimeType: string; data: string };
};

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function imageMime(value: unknown): value is ImageMime {
  return typeof value === "string" && mimeTypes.includes(value);
}

function detectMime(bytes: Uint8Array): ImageMime | undefined {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 &&
      bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) return "image/webp";
  return undefined;
}

function decodeImage(data: unknown, mimeType: unknown, limit: number, code: "INVALID_INPUT" | "INVALID_RESPONSE"): ArtworkResult {
  if (!imageMime(mimeType) || typeof data !== "string" || !data.length) throw new ProviderError(code);
  if (data.length > Math.ceil(limit / 3) * 4) throw new ProviderError(code === "INVALID_INPUT" ? code : "OUTPUT_TOO_LARGE");
  if (data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new ProviderError(code);
  let binary: string;
  try {
    binary = atob(data);
    if (btoa(binary) !== data) throw new Error();
  } catch {
    throw new ProviderError(code);
  }
  if (binary.length > limit) throw new ProviderError(code === "INVALID_INPUT" ? code : "OUTPUT_TOO_LARGE");
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (detectMime(bytes) !== mimeType) throw new ProviderError(code);
  return { bytes, mimeType };
}

function endpoint(baseUrl: string): string {
  try {
    const url = new URL(baseUrl);
    const path = url.pathname.replace(/\/+$/, "");
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        (path && !path.endsWith("/v1"))) throw new Error();
    url.pathname = `${path.replace(/\/v1$/, "")}/v1beta/models/${MODEL}:generateContent`;
    return url.toString();
  } catch {
    throw new ProviderError("INVALID_CONFIGURATION");
  }
}

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(new ProviderError("TIMEOUT"));
    };
    // Always observe late completion/rejection, including mocks that ignore abort.
    operation.then(
      (value) => { signal.removeEventListener("abort", onAbort); resolve(value); },
      (error) => { signal.removeEventListener("abort", onAbort); reject(error); },
    );
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function withDeadline<T>(milliseconds: number, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), milliseconds);
  try {
    return await abortable(operation(controller.signal), controller.signal);
  } catch (error) {
    if (controller.signal.aborted) throw new ProviderError("TIMEOUT");
    if (error instanceof ProviderError) throw error;
    throw new ProviderError("UPSTREAM_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

function cancel(response: Response): void {
  // Cancelling a broken stream must not hold the deadline open.
  void response.body?.cancel().catch(() => undefined);
}

async function boundedBytes(response: Response, limit: number, signal: AbortSignal): Promise<Uint8Array> {
  if (Number(response.headers.get("Content-Length")) > limit) {
    cancel(response);
    throw new ProviderError("OUTPUT_TOO_LARGE");
  }
  if (!response.body) throw new ProviderError("INVALID_RESPONSE");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await abortable(reader.read(), signal);
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new ProviderError("OUTPUT_TOO_LARGE");
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    chunks.length = 0;
    return bytes;
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

type ImagePart = { data: unknown; mimeType: unknown } | { url: unknown; mimeType: unknown };

function selectImage(payload: unknown): ImagePart {
  const data = record(payload);
  const feedback = record(data?.promptFeedback ?? data?.prompt_feedback);
  const blockReason = feedback?.blockReason ?? feedback?.block_reason;
  if (blockReason && blockReason !== "BLOCK_REASON_UNSPECIFIED") throw new ProviderError("BLOCKED");
  if (!Array.isArray(data?.candidates)) throw new ProviderError("INVALID_RESPONSE");
  let blocked = false;
  for (const value of data.candidates) {
    const candidate = record(value);
    if (!candidate) continue;
    const finishReason = candidate.finishReason ?? candidate.finish_reason;
    const ratings = candidate.safetyRatings ?? candidate.safety_ratings;
    if ((finishReason && finishReason !== "STOP") || (Array.isArray(ratings) && ratings.some((rating) => record(rating)?.blocked === true))) {
      blocked = true;
      continue;
    }
    const parts = record(candidate.content)?.parts;
    if (!Array.isArray(parts)) continue;
    for (const value of parts) {
      const part = record(value);
      if (!part || part.thought) continue;
      const inline = record(part.inlineData ?? part.inline_data);
      if (inline) return { data: inline.data, mimeType: inline.mimeType ?? inline.mime_type };
      const file = record(part.fileData ?? part.file_data);
      if (file) return { url: file.fileUri ?? file.file_uri, mimeType: file.mimeType ?? file.mime_type };
    }
  }
  throw new ProviderError(blocked ? "BLOCKED" : "INVALID_RESPONSE");
}

function resultUrl(value: unknown): string {
  try {
    if (typeof value !== "string" || value.length > 8192) throw new Error();
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash ||
        (url.port && url.port !== "443") || !/^apioss[0-9]+\.sydney-ai\.com$/.test(url.hostname) ||
        !/^\/(?:img|ximg)\//.test(url.pathname)) throw new Error();
    return url.toString();
  } catch {
    throw new ProviderError("INVALID_RESPONSE");
  }
}

/** One billable request. The caller owns session limits, storage and retry decisions. */
export async function generateArtwork(options: ArtworkRequest, fetchImpl: typeof fetch = fetch): Promise<ArtworkResult> {
  const apiKey = typeof options.apiKey === "string" ? options.apiKey.trim() : "";
  if (!apiKey || /^(?:sk[-_])?your(?:[-_]|$)/i.test(apiKey)) throw new ProviderError("NOT_CONFIGURED");
  const url = endpoint(options.baseUrl);
  if (typeof options.prompt !== "string" || !options.prompt.trim() || options.prompt.length > 20_000) throw new ProviderError("INVALID_INPUT");
  if (options.reference) decodeImage(options.reference.data, options.reference.mimeType, MAX_REFERENCE_BYTES, "INVALID_INPUT");
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [
      { text: options.prompt },
      ...(options.reference ? [{ inlineData: { mimeType: options.reference.mimeType, data: options.reference.data } }] : []),
    ] }],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { imageSize: "4K" } },
  });
  const part = await withDeadline(180_000, async (signal) => {
    const response = await abortable(fetchImpl(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body,
      redirect: "manual",
      signal,
    }), signal);
    if (!response.ok || response.redirected) {
      cancel(response);
      throw new ProviderError("UPSTREAM_ERROR");
    }
    const bytes = await boundedBytes(response, MAX_RESPONSE_BYTES, signal);
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch { throw new ProviderError("INVALID_RESPONSE"); }
    return selectImage(payload);
  });
  if ("data" in part) return decodeImage(part.data, part.mimeType, MAX_IMAGE_BYTES, "INVALID_RESPONSE");
  if (!imageMime(part.mimeType)) throw new ProviderError("INVALID_RESPONSE");
  const mimeType = part.mimeType;
  const downloadUrl = resultUrl(part.url);
  return withDeadline(30_000, async (signal) => {
    const response = await abortable(fetchImpl(downloadUrl, { method: "GET", redirect: "manual", credentials: "omit", signal }), signal);
    if (!response.ok || response.redirected) {
      cancel(response);
      throw new ProviderError("INVALID_RESPONSE");
    }
    const contentType = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
    if (contentType && contentType !== "application/octet-stream" && contentType !== mimeType) {
      cancel(response);
      throw new ProviderError("INVALID_RESPONSE");
    }
    const bytes = await boundedBytes(response, MAX_IMAGE_BYTES, signal);
    if (detectMime(bytes) !== mimeType) throw new ProviderError("INVALID_RESPONSE");
    return { bytes, mimeType };
  });
}
