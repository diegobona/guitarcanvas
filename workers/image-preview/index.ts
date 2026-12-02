export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

type PreviewEnvironment = { IMAGES: Pick<ImagePreviewWorkerEnv["IMAGES"], "input"> };
type SourceMime = "image/png" | "image/jpeg" | "image/webp";

class SourceError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

function fail(code: string, status: number, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "application/json; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify({ error: code }), { status, headers: responseHeaders });
}

async function readSource(request: Request): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get("Content-Length")) > MAX_SOURCE_BYTES) throw new SourceError(413, "SOURCE_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw new SourceError(400, "EMPTY_SOURCE");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_SOURCE_BYTES) {
        await reader.cancel();
        throw new SourceError(413, "SOURCE_TOO_LARGE");
      }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  if (!size) throw new SourceError(400, "EMPTY_SOURCE");
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

function sourceMime(bytes: Uint8Array): SourceMime | undefined {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 &&
    bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) return "image/webp";
  return undefined;
}

/** Service-binding-only endpoint. Takes bytes, never a URL or user credentials. */
export async function handlePreviewRequest(request: Request, env: PreviewEnvironment): Promise<Response> {
  if (request.method !== "POST") return fail("METHOD", 405, { Allow: "POST" });
  const mimeType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (!["image/png", "image/jpeg", "image/webp"].includes(mimeType ?? "")) return fail("SOURCE_TYPE", 415);
  try {
    const bytes = await readSource(request);
    if (sourceMime(bytes) !== mimeType) return fail("SOURCE_TYPE", 415);
    const result = await env.IMAGES.input(new Response(bytes).body!)
      .transform({ width: 1200, height: 1200, fit: "scale-down" })
      .output({ format: "image/jpeg", quality: 82, background: "#ffffff", anim: false });
    const response = result.response();
    if (!response.ok || !response.body || response.headers.get("Content-Type") !== "image/jpeg") return fail("PREVIEW_FAILED", 502);
    return new Response(response.body, { headers: {
      "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if (error instanceof SourceError) return fail(error.code, error.status);
    return fail("PREVIEW_FAILED", 502);
  }
}

export default { fetch: handlePreviewRequest } satisfies ExportedHandler<ImagePreviewWorkerEnv>;
