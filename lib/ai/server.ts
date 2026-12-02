import { designStyles, type AiDesign, type AiSession, type DesignStyle } from "./contracts";
import { buildArtworkPrompt } from "./prompts";
import { generateArtwork } from "./provider";

export type AiEnv = Required<CloudflareEnv> & { OPENAI_API_KEY?: string; AI_SESSION_SECRET?: string };
type SessionRow = { id: string; token_hash: string; visitor_key: string; prompt: string; style: DesignStyle; reference_key: string | null; created_at: number; expires_at: number };
type DesignRow = { id: string; session_id: string; slot: number; status: AiDesign["status"]; attempts: number; source_id: string | null; instruction: string | null; image_key: string | null; error: string | null; created_at: number; updated_at: number };
const COOKIE = "gc_ai_session";
const SESSION_MS = 24 * 60 * 60 * 1000;
const STALE_MS = 5 * 60 * 1000;
const MAX_BODY = 4 * 1024 * 1024;
const encoder = new TextEncoder();

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "application/json; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}

export const PURCHASE_REQUIRED_MESSAGE = "AI generation requires a design pack. Sales are not open yet.";

function requireGenerationPurchase(): void {
  // Fail closed until server-verified payment entitlements are implemented.
  // AI_ENABLED, an existing trial cookie, or client-supplied paid flags cannot unlock generation.
  throw new HttpError(402, "PURCHASE_REQUIRED", PURCHASE_REQUIRED_MESSAGE);
}

export function assertSameOrigin(request: Request) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) {
    throw new HttpError(403, "ORIGIN", "Please start your design from the GuitarCanvas website.");
  }
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "CONTENT_TYPE", "Please send a JSON design request.");
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length")) > MAX_BODY) throw new HttpError(413, "TOO_LARGE", "Please choose a smaller reference image.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "EMPTY", "Your request is empty.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > MAX_BODY) { await reader.cancel(); throw new HttpError(413, "TOO_LARGE", "Please choose a smaller reference image."); }
    chunks.push(chunk.value);
  }
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.length; }
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(joined));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch { throw new HttpError(400, "INVALID_JSON", "Your request could not be read."); }
}

function validText(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || value.trim().length < 3 || value.trim().length > max) {
    throw new HttpError(400, "INVALID_TEXT", `${label} must contain 3 to ${max} characters.`);
  }
  return value.trim();
}

export function parseReference(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw new HttpError(400, "REFERENCE", "Use a JPG or PNG artwork reference.");
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) throw new HttpError(400, "REFERENCE", "Use a valid JPG or PNG artwork reference.");
  let binary: string;
  try {
    binary = atob(match[2]);
    if (btoa(binary) !== match[2]) throw new Error();
  } catch { throw new HttpError(400, "REFERENCE", "Use a valid JPG or PNG artwork reference."); }
  if (binary.length > 3 * 1024 * 1024) throw new HttpError(413, "REFERENCE", "Your reference must be smaller than 3 MB.");
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if ((match[1] === "image/png" && !png) || (match[1] === "image/jpeg" && !jpg)) throw new HttpError(400, "REFERENCE", "That file is not a valid JPG or PNG.");
  return { mimeType: match[1], bytes };
}

function base64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

async function hash(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function visitorKey(request: Request, secret: string, day: string) {
  const ip = request.headers.get("CF-Connecting-IP") ?? (new URL(request.url).hostname === "localhost" || new URL(request.url).hostname === "127.0.0.1" ? "local-development" : null);
  if (!ip) throw new HttpError(503, "NETWORK", "The AI trial is temporarily unavailable.");
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${day}:${ip}`));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function currentSession(request: Request, env: AiEnv) {
  const token = request.headers.get("Cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return env.AI_DB.prepare("SELECT * FROM ai_sessions WHERE token_hash = ? AND expires_at > ?").bind(await hash(token), Date.now()).first<SessionRow>();
}

function publicDesign(row: DesignRow): AiDesign {
  return { id: row.id, slot: row.slot, status: row.status, ...(row.status === "complete" ? artworkUrls(row.id) : {}), ...(row.error ? { error: row.error } : {}) };
}

function artworkUrls(id: string) {
  return { imageUrl: `/api/ai/artwork/${id}`, previewUrl: `/api/ai/artwork/${id}?preview=1` };
}

async function publicSession(session: SessionRow, env: AiEnv): Promise<AiSession> {
  await env.AI_DB.prepare("UPDATE ai_designs SET status = 'failed', error = ?, updated_at = ? WHERE session_id = ? AND status = 'pending' AND updated_at < ?")
    .bind("This request was interrupted. Your completed designs remain available.", Date.now(), session.id, Date.now() - STALE_MS).run();
  const rows = await env.AI_DB.prepare("SELECT * FROM ai_designs WHERE session_id = ? ORDER BY slot").bind(session.id).all<DesignRow>();
  const revision = rows.results.find((row) => row.slot === 3);
  return { id: session.id, prompt: session.prompt, style: session.style, designs: rows.results.map(publicDesign), expiresAt: session.expires_at,
    ...(revision?.source_id ? { revisionSourceId: revision.source_id, revisionPrompt: revision.instruction ?? undefined } : {}) };
}

export async function getSession(request: Request, env: AiEnv) {
  if (!env.AI_DB || !env.AI_IMAGES) return json({ enabled: false, session: null, message: PURCHASE_REQUIRED_MESSAGE });
  const session = await currentSession(request, env);
  return json({ enabled: false, session: session ? await publicSession(session, env) : null, message: PURCHASE_REQUIRED_MESSAGE });
}

export async function createSession(request: Request, env: AiEnv) {
  requireGenerationPurchase();
  const existing = await currentSession(request, env);
  if (existing) return json({ enabled: true, session: await publicSession(existing, env) });
  const input = await readJson(request);
  const prompt = validText(input.prompt, "Your description", 1200);
  if (!designStyles.some((style) => style.id === input.style)) throw new HttpError(400, "STYLE", "Please choose a design style.");
  const reference = parseReference(input.referenceDataUrl);
  const now = Date.now();
  const visitor = await visitorKey(request, env.AI_SESSION_SECRET!, new Date(now).toISOString().slice(0, 10));
  const previous = await env.AI_DB.prepare("SELECT id FROM ai_sessions WHERE visitor_key = ?").bind(visitor).first();
  if (previous) throw new HttpError(429, "DAILY_LIMIT", "Today's free AI trial has already been used on this network. Return to your existing browser session or try again tomorrow.");
  const id = crypto.randomUUID();
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const session: SessionRow = { id, token_hash: await hash(token), visitor_key: visitor, prompt, style: input.style as DesignStyle, reference_key: reference ? `${id}/reference` : null, created_at: now, expires_at: now + SESSION_MS };
  try {
    await env.AI_DB.prepare("INSERT INTO ai_sessions (id,token_hash,visitor_key,prompt,style,reference_key,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)")
      .bind(id, session.token_hash, visitor, prompt, session.style, session.reference_key, now, session.expires_at).run();
  } catch { throw new HttpError(429, "DAILY_LIMIT", "A free AI session has already been started on this network today."); }
  if (reference) {
    try { await env.AI_IMAGES.put(session.reference_key!, reference.bytes, { httpMetadata: { contentType: reference.mimeType } }); }
    catch { await env.AI_DB.prepare("DELETE FROM ai_sessions WHERE id = ?").bind(id).run(); throw new HttpError(503, "STORAGE", "Your reference could not be saved. Please try again."); }
  }
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return json({ enabled: true, session: await publicSession(session, env) }, 201, { "Set-Cookie": `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api/ai; Max-Age=86400${secure}` });
}

export async function generate(request: Request, env: AiEnv, revision: boolean) {
  requireGenerationPurchase();
  const session = await currentSession(request, env);
  if (!session) throw new HttpError(401, "SESSION", "Start or restore your AI design session first.");
  const input = await readJson(request);
  const slot = revision ? 3 : input.slot;
  if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0 || slot > (revision ? 3 : 2)) throw new HttpError(400, "SLOT", "Choose one of the three design directions.");
  await publicSession(session, env);
  const old = await env.AI_DB.prepare("SELECT * FROM ai_designs WHERE session_id = ? AND slot = ?").bind(session.id, slot).first<DesignRow>();
  if (old?.status === "complete") return json({ design: publicDesign(old) });
  if (old?.status === "pending") return json({ design: publicDesign(old) }, 202);
  if (old && old.attempts >= 2) throw new HttpError(429, "RETRY_LIMIT", "This design has reached its retry limit. Your completed designs are still available to download.");
  let referenceKey = session.reference_key;
  let sourceId: string | null = null;
  let instruction: string | null = null;
  if (revision) {
    instruction = old?.instruction ?? validText(input.instruction, "Your revision", 600);
    sourceId = old?.source_id ?? (typeof input.sourceId === "string" ? input.sourceId : "");
    const source = await env.AI_DB.prepare("SELECT * FROM ai_designs WHERE id = ? AND session_id = ? AND slot < 3 AND status = 'complete'").bind(sourceId, session.id).first<DesignRow>();
    if (!source?.image_key) throw new HttpError(400, "SOURCE", "Select a completed original design to revise.");
    referenceKey = source.image_key;
  }
  const id = old?.id ?? crypto.randomUUID();
  const now = Date.now();
  let task: DesignRow | null;
  try {
    task = await env.AI_DB.prepare(`INSERT INTO ai_designs (id,session_id,slot,status,attempts,source_id,instruction,created_at,updated_at) VALUES (?,?,?,'pending',1,?,?,?,?)
      ON CONFLICT(session_id,slot) DO UPDATE SET status='pending', attempts=attempts+1, error=NULL, updated_at=excluded.updated_at
      WHERE ai_designs.status='failed' AND ai_designs.attempts<2 RETURNING *`)
      .bind(id, session.id, slot, sourceId, instruction, now, now).first<DesignRow>();
  } catch { throw new HttpError(409, "BUSY", "Another design is still generating. Wait for it to finish before starting the next one."); }
  if (!task) throw new HttpError(409, "BUSY", "This design is already being processed. Refresh the session to see its status.");
  const limit = Math.max(0, Math.min(1000, Number(env.AI_DAILY_IMAGE_LIMIT) || 0));
  const day = new Date(now).toISOString().slice(0, 10);
  try {
    const budget = await env.AI_DB.prepare(`INSERT INTO ai_daily_usage (day,attempts) SELECT ?,1 WHERE ? > 0
      ON CONFLICT(day) DO UPDATE SET attempts=attempts+1 WHERE attempts < ? RETURNING attempts`).bind(day, limit, limit).first();
    if (!budget) {
      await env.AI_DB.prepare("UPDATE ai_designs SET status='failed', attempts=attempts-1, error=?, updated_at=? WHERE id=? AND attempts=? AND status='pending'")
        .bind("The free AI trial has reached today's capacity. Please try again tomorrow.", Date.now(), id, task.attempts).run();
      throw new HttpError(429, "CAPACITY", "The free AI trial has reached today's capacity. Your existing designs remain available.");
    }
    let reference: { mimeType: string; data: string } | undefined;
    if (referenceKey) {
      const object = await env.AI_IMAGES.get(referenceKey);
      if (!object) throw new Error("REFERENCE_UNAVAILABLE");
      reference = { mimeType: object.httpMetadata?.contentType ?? "image/png", data: base64(new Uint8Array(await object.arrayBuffer())) };
    }
    const result = await generateArtwork({ apiKey: env.OPENAI_API_KEY!, baseUrl: env.OPENAI_BASE_URL,
      prompt: buildArtworkPrompt(session.prompt, session.style, slot, instruction ?? undefined), reference });
    const imageKey = `${session.id}/${id}/attempt-${task.attempts}`;
    await env.AI_IMAGES.put(imageKey, result.bytes, { httpMetadata: { contentType: result.mimeType } });
    const finalized = await env.AI_DB.prepare("UPDATE ai_designs SET status='complete', image_key=?, error=NULL, updated_at=? WHERE id=? AND attempts=? AND status='pending'")
      .bind(imageKey, Date.now(), id, task.attempts).run();
    if (finalized.meta.changes !== 1) throw new HttpError(409, "SUPERSEDED", "This request was superseded. Refresh your saved session for the latest design.");
    console.log(JSON.stringify({ event: "ai_design_complete", designId: id, slot }));
    return json({ design: { id, slot, status: "complete", ...artworkUrls(id) } });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code).replace(/[^A-Z_]/g, "").slice(0, 50) : "GENERATION_FAILED";
    const message = "This design could not be generated. You can retry it once; completed designs are kept.";
    await env.AI_DB.prepare("UPDATE ai_designs SET status='failed', error=?, updated_at=? WHERE id=? AND attempts=? AND status='pending'").bind(message, Date.now(), id, task.attempts).run();
    console.warn(JSON.stringify({ event: "ai_design_failed", designId: id, code }));
    throw new HttpError(502, code, message);
  }
}

export async function artwork(request: Request, env: AiEnv, id: string) {
  const session = await currentSession(request, env);
  if (!session) throw new HttpError(401, "SESSION", "Your design session has expired. Please start a new session.");
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new HttpError(404, "NOT_FOUND", "Artwork not found.");
  const row = await env.AI_DB.prepare("SELECT * FROM ai_designs WHERE id=? AND session_id=? AND status='complete'").bind(id, session.id).first<DesignRow>();
  if (!row?.image_key) throw new HttpError(404, "NOT_FOUND", "Artwork not found.");
  const wantsPreview = new URL(request.url).searchParams.get("preview") === "1";
  const previewKey = `${row.image_key}/preview-v1.jpg`;
  let object = wantsPreview ? await env.AI_IMAGES.get(previewKey) : null;
  let previewFallback = false;
  if (!object && wantsPreview && env.AI_PREVIEW) {
    const previewStarted = Date.now();
    const source = await env.AI_IMAGES.get(row.image_key);
    if (!source) throw new HttpError(404, "NOT_FOUND", "Artwork is no longer available.");
    try {
      // Only the private service binding sees the original bytes; no public image URL.
      const optimized = await env.AI_PREVIEW.fetch("https://preview.internal/", {
        method: "POST", body: source.body,
        headers: { "Content-Type": source.httpMetadata?.contentType ?? "image/png" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!optimized.ok || optimized.headers.get("Content-Type")?.split(";")[0] !== "image/jpeg") {
        await optimized.body?.cancel();
        throw new Error("PREVIEW_UNAVAILABLE");
      }
      const bytes = new Uint8Array(await optimized.arrayBuffer());
      if (bytes.length > 2 * 1024 * 1024 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error("INVALID_PREVIEW");
      await env.AI_IMAGES.put(previewKey, bytes, { httpMetadata: { contentType: "image/jpeg" } });
      object = await env.AI_IMAGES.get(previewKey);
      console.log(JSON.stringify({ event: "ai_preview_created", designId: id, sourceBytes: source.size, previewBytes: bytes.length, durationMs: Date.now() - previewStarted }));
    } catch {
      // Preserve existing artwork if the optional image optimizer is unavailable.
      console.warn(JSON.stringify({ event: "ai_preview_fallback", designId: id }));
    }
  }
  if (!object) {
    previewFallback = wantsPreview;
    object = await env.AI_IMAGES.get(row.image_key);
  }
  if (!object) throw new HttpError(404, "NOT_FOUND", "Artwork is no longer available.");
  // Browser-only caching is bounded by session expiry. Vary prevents reuse under
  // another cookie; every network/conditional request above still checks ownership.
  const maxAge = Math.max(0, Math.min(3600, Math.floor((session.expires_at - Date.now()) / 1000)));
  const headers = new Headers({
    "Content-Type": object.httpMetadata?.contentType ?? "image/png",
    "Cache-Control": previewFallback ? "private, no-store" : `private, max-age=${maxAge}, must-revalidate`,
    "Vary": "Cookie", "ETag": object.httpEtag,
    "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin",
  });
  if (!previewFallback && request.headers.get("If-None-Match") === object.httpEtag) {
    await object.body.cancel();
    return new Response(null, { status: 304, headers });
  }
  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { headers });
}
