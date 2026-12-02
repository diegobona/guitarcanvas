import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { before, describe, it, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare, Response as MiniflareResponse } from "miniflare";

const origin = "https://guitarcanvas.test";
const providerPath = "/v1beta/models/nano-banana-2:generateContent";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW0kAAAAASUVORK5CYII=";
const generated = (data = png) => JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ inlineData: { mimeType: "image/png", data } }] } }] });
let script: string;
let migration: string;

before(async () => {
  const bundle = await build({
    stdin: {
      contents: 'import { onRequest } from "./functions/api/ai/[[path]].ts"; export default { fetch(request, env) { return onRequest({request,env}); } };',
      resolveDir: process.cwd(), loader: "ts",
    },
    bundle: true, write: false, format: "esm", platform: "browser", target: "es2022",
  });
  script = bundle.outputFiles[0].text;
  migration = await readFile(new URL("../migrations/0001_ai_studio.sql", import.meta.url), "utf8");
});

async function fixture(context: TestContext, limit = "32", enabled = "true", previewStatus = 200) {
  const calls: { body: string }[] = [];
  const previewCalls: number[] = [];
  const previewBytes = new Uint8Array([255, 216, 255, 224, 0, 1, 255, 217]);
  const replies: { status: number; data: string; milliseconds: number; remaining: number }[] = [];
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: "2026-12-02",
    outboundService: async (request) => {
      assert.equal(request.url, "https://api.tu-zi.com" + providerPath);
      assert.equal(request.method, "POST");
      const reply = replies.find((value) => value.remaining > 0);
      assert.ok(reply, "Unexpected external call; no network access is allowed in these tests");
      reply.remaining--;
      calls.push({ body: await request.text() });
      if (reply.milliseconds) await delay(reply.milliseconds);
      return new MiniflareResponse(reply.data, { status: reply.status, headers: { "Content-Type": "application/json" } });
    },
    d1Databases: ["AI_DB"], r2Buckets: ["AI_IMAGES"],
    serviceBindings: { AI_PREVIEW: async (request) => {
      assert.equal(request.method, "POST");
      assert.equal(request.headers.get("content-type"), "image/png");
      previewCalls.push((await request.arrayBuffer()).byteLength);
      return new MiniflareResponse(previewBytes, { status: previewStatus, headers: { "Content-Type": "image/jpeg" } });
    } },
    bindings: { AI_ENABLED: enabled, AI_DAILY_IMAGE_LIMIT: limit, OPENAI_BASE_URL: "https://api.tu-zi.com/v1", OPENAI_API_KEY: "test-only-provider-key", AI_SESSION_SECRET: "test-only-session-secret" },
  }));
  context.after(async () => { await mf.dispose(); });
  const db = await mf.getD1Database("AI_DB");
  const bucket = await mf.getR2Bucket("AI_IMAGES");
  await db.batch(migration.split(";").map((statement) => statement.trim()).filter(Boolean).map((statement) => db.prepare(statement)));
  function provider(status = 200, data = generated(), milliseconds = 0) {
    const reply = { status, data, milliseconds, remaining: 1 };
    replies.push(reply);
    return { times(count: number) { reply.remaining = count; } };
  }
  const post = (path: string, body: unknown, cookie = "", ip = "203.0.113.1") => mf.dispatchFetch(origin + path, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie, "CF-Connecting-IP": ip }, body: JSON.stringify(body),
  });
  const get = (path: string, cookie = "", headers: Record<string, string> = {}) => mf.dispatchFetch(origin + path, { headers: { Cookie: cookie, ...headers } });
  async function start(ip = "203.0.113.1", extra: Record<string, unknown> = {}) {
    const response = await post("/api/ai/session", { prompt: "Green botanical shapes with cream details", style: "botanical", ...extra }, "", ip);
    assert.equal(response.status, 201, await response.clone().text());
    const cookie = response.headers.get("set-cookie")!.split(";")[0];
    const body = await response.json() as { session: { id: string } };
    return { cookie, id: body.session.id, headers: response.headers };
  }
  return { mf, db, bucket, calls, previewCalls, previewBytes, provider, post, get, start };
}

async function waitFor(check: () => boolean | Promise<boolean>) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return;
    await delay(10);
  }
  assert.fail("Expected local test state was not reached");
}

describe("AI Pages API with real local D1 and R2", () => {
  it("sets a secure session cookie and recovers only that browser's session", async (context) => {
    const f = await fixture(context);
    const owner = await f.start();
    const other = await f.start("203.0.113.2");
    assert.match(owner.headers.get("set-cookie")!, /HttpOnly; SameSite=Strict; Path=\/api\/ai; Max-Age=86400; Secure/);
    const recovered = await (await f.get("/api/ai/session", owner.cookie)).json() as { session: { id: string } };
    assert.equal(recovered.session.id, owner.id);
    const isolated = await (await f.get("/api/ai/session", other.cookie)).json() as { session: { id: string } };
    assert.equal(isolated.session.id, other.id);
    const absent = await (await f.get("/api/ai/session", "gc_ai_session=forged")).json() as { session: null };
    assert.equal(absent.session, null);
  });

  it("uses a unique network/day reservation under concurrent session creation", async (context) => {
    const f = await fixture(context);
    const requests = await Promise.all([0, 1].map(() => f.post("/api/ai/session", { prompt: "Blue waves artwork", style: "custom" })));
    assert.deepEqual(requests.map((response) => response.status).sort(), [201, 429]);
    assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_sessions").first<{ count: number }>())?.count, 1);
    assert.equal(f.calls.length, 0);
  });

  it("rejects cross-origin writes and non-JSON requests before creating sessions", async (context) => {
    const f = await fixture(context);
    const foreign = await f.mf.dispatchFetch(origin + "/api/ai/session", { method: "POST", headers: { Origin: "https://other.test", "Content-Type": "application/json" }, body: "{}" });
    assert.equal(foreign.status, 403);
    const notJson = await f.mf.dispatchFetch(origin + "/api/ai/session", { method: "POST", headers: { Origin: origin, "Content-Type": "text/plain" }, body: "{}" });
    assert.equal(notJson.status, 415);
    assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_sessions").first<{ count: number }>())?.count, 0);
  });

  it("rejects malformed references without consuming the network trial", async (context) => {
    const f = await fixture(context);
    for (const data of ["iVBORw==", "iVBORw0KGgp="]) {
      const invalid = await f.post("/api/ai/session", { prompt: "Blue waves artwork", style: "custom", referenceDataUrl: `data:image/png;base64,${data}` });
      assert.equal(invalid.status, 400);
    }
    assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_sessions").first<{ count: number }>())?.count, 0);
    const { cookie } = await f.start("203.0.113.1", { referenceDataUrl: `data:image/png;base64,${png}` });
    f.provider();
    const response = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(JSON.parse(f.calls[0].body).contents[0].parts[1].inlineData.data, png);
  });

  it("generates once despite duplicate clicks and reuses a completed slot", async (context) => {
    const f = await fixture(context);
    const { cookie } = await f.start();
    f.provider(200, generated(), 150);
    const first = f.post("/api/ai/generate", { slot: 0 }, cookie);
    await waitFor(() => f.calls.length === 1);
    const duplicate = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.ok([202, 409].includes(duplicate.status));
    const complete = await first;
    assert.equal(complete.status, 200, await complete.clone().text());
    const again = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.equal(again.status, 200);
    assert.equal(f.calls.length, 1);
    assert.equal((await f.db.prepare("SELECT attempts FROM ai_daily_usage").first<{ attempts: number }>())?.attempts, 1);
  });

  it("allows only one concurrent design per session across different slots", async (context) => {
    const f = await fixture(context);
    const { cookie } = await f.start();
    f.provider(200, generated(), 150);
    const first = f.post("/api/ai/generate", { slot: 0 }, cookie);
    await waitFor(() => f.calls.length === 1);
    const overlapping = await f.post("/api/ai/generate", { slot: 1 }, cookie);
    assert.equal(overlapping.status, 409);
    assert.equal((await first).status, 200);
    assert.equal(f.calls.length, 1);
  });

  it("enforces the global daily cap atomically across sessions", async (context) => {
    const f = await fixture(context, "1");
    const one = await f.start("203.0.113.1");
    const two = await f.start("203.0.113.2");
    f.provider(200, generated(), 50);
    const responses = await Promise.all([one, two].map(({ cookie }) => f.post("/api/ai/generate", { slot: 0 }, cookie)));
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 429]);
    assert.equal(f.calls.length, 1);
    assert.equal((await f.db.prepare("SELECT attempts FROM ai_daily_usage").first<{ attempts: number }>())?.attempts, 1);
    const denied = await f.db.prepare("SELECT attempts,status FROM ai_designs WHERE status='failed'").first<{ attempts: number; status: string }>();
    assert.equal(denied?.attempts, 0);
  });

  it("makes no provider call when the global budget is zero", async (context) => {
    const f = await fixture(context, "0");
    const { cookie } = await f.start();
    const response = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.equal(response.status, 429);
    assert.equal(f.calls.length, 0);
    assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_daily_usage").first<{ count: number }>())?.count, 0);
  });

  it("permits one manual failure retry and prevents a third paid attempt", async (context) => {
    const f = await fixture(context);
    const { cookie } = await f.start();
    f.provider(503, "private provider details").times(2);
    assert.equal((await f.post("/api/ai/generate", { slot: 0 }, cookie)).status, 502);
    assert.equal((await f.post("/api/ai/generate", { slot: 0 }, cookie)).status, 502);
    const last = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.equal(last.status, 429);
    assert.equal((await last.json() as { error: string }).error, "RETRY_LIMIT");
    assert.equal(f.calls.length, 2);
    assert.equal((await f.db.prepare("SELECT attempts FROM ai_daily_usage").first<{ attempts: number }>())?.attempts, 2);
  });

  it("recovers a failed design on its permitted manual retry", async (context) => {
    const f = await fixture(context);
    const { cookie } = await f.start();
    f.provider(503, "upstream unavailable");
    f.provider();
    assert.equal((await f.post("/api/ai/generate", { slot: 0 }, cookie)).status, 502);
    const retry = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.equal(retry.status, 200, await retry.clone().text());
    const row = await f.db.prepare("SELECT status,attempts,error,image_key FROM ai_designs").first<{ status: string; attempts: number; error: string | null; image_key: string }>();
    assert.equal(row?.status, "complete");
    assert.equal(row?.attempts, 2);
    assert.equal(row?.error, null);
    assert.match(row?.image_key ?? "", /attempt-2$/);
    assert.equal(f.calls.length, 2);
  });

  it("isolates images and revision sources between sessions", async (context) => {
    const f = await fixture(context);
    const owner = await f.start("203.0.113.1");
    const other = await f.start("203.0.113.2");
    f.provider();
    const result = await (await f.post("/api/ai/generate", { slot: 0 }, owner.cookie)).json() as { design: { id: string; imageUrl: string } };
    const ownImage = await f.get(result.design.imageUrl, owner.cookie);
    assert.equal(ownImage.status, 200);
    assert.equal(ownImage.headers.get("Cross-Origin-Resource-Policy"), "same-origin");
    assert.match(ownImage.headers.get("Cache-Control")!, /private, max-age=\d+, must-revalidate/);
    assert.equal(ownImage.headers.get("Vary"), "Cookie");
    assert.equal((await f.get(result.design.imageUrl, other.cookie)).status, 404);
    assert.equal((await f.get(result.design.imageUrl)).status, 401);
    const revision = await f.post("/api/ai/revise", { sourceId: result.design.id, instruction: "More blue please" }, other.cookie);
    assert.equal(revision.status, 400);
    assert.equal(f.calls.length, 1);
  });

  it("creates a small private preview once while preserving original artwork", async (context) => {
    const f = await fixture(context);
    const { cookie } = await f.start();
    f.provider();
    const { design } = await (await f.post("/api/ai/generate", { slot: 0 }, cookie)).json() as { design: { id: string; imageUrl: string; previewUrl: string } };
    assert.equal(design.previewUrl, `${design.imageUrl}?preview=1`);
    const first = await f.get(design.previewUrl, cookie);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("Content-Type"), "image/jpeg");
    assert.deepEqual(new Uint8Array(await first.arrayBuffer()), f.previewBytes);
    const second = await f.get(design.previewUrl, cookie);
    assert.deepEqual(new Uint8Array(await second.arrayBuffer()), f.previewBytes);
    assert.equal(f.previewCalls.length, 1);
    const original = await f.get(design.imageUrl, cookie);
    assert.equal(original.headers.get("Content-Type"), "image/png");
    assert.equal(Buffer.from(await original.arrayBuffer()).toString("base64"), png);
    assert.equal(f.calls.length, 1, "Preview resizing must never spend an AI generation");
  });

  it("revalidates ownership before serving a cached preview or a 304", async (context) => {
    const f = await fixture(context);
    const owner = await f.start();
    const other = await f.start("203.0.113.2");
    f.provider();
    const { design } = await (await f.post("/api/ai/generate", { slot: 0 }, owner.cookie)).json() as { design: { previewUrl: string } };
    const image = await f.get(design.previewUrl, owner.cookie);
    const etag = image.headers.get("ETag");
    assert.ok(etag);
    assert.equal(image.headers.get("Vary"), "Cookie");
    assert.equal(Number(image.headers.get("Content-Length")), f.previewBytes.length);
    assert.equal((await f.get(design.previewUrl, owner.cookie, { "If-None-Match": etag })).status, 304);
    assert.equal((await f.get(design.previewUrl, other.cookie, { "If-None-Match": etag })).status, 404);
    assert.equal((await f.get(design.previewUrl, "", { "If-None-Match": etag })).status, 401);
    assert.equal(f.previewCalls.length, 1);
  });

  it("keeps original images available when preview transformation fails", async (context) => {
    const f = await fixture(context, "32", "true", 503);
    const { cookie } = await f.start();
    f.provider();
    const { design } = await (await f.post("/api/ai/generate", { slot: 0 }, cookie)).json() as { design: { previewUrl: string } };
    const response = await f.get(design.previewUrl, cookie);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "image/png");
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("base64"), png);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.equal(f.previewCalls.length, 1);
    assert.equal(f.calls.length, 1);
  });

  it("revises its own selected source once and retains the revision on repeated clicks", async (context) => {
    const f = await fixture(context);
    const { cookie } = await f.start();
    f.provider().times(2);
    const original = await (await f.post("/api/ai/generate", { slot: 0 }, cookie)).json() as { design: { id: string } };
    const revision = await f.post("/api/ai/revise", { sourceId: original.design.id, instruction: "Make the flowers blue" }, cookie);
    assert.equal(revision.status, 200, await revision.clone().text());
    const body = JSON.parse(f.calls[1].body);
    assert.equal(body.contents[0].parts[1].inlineData.data, png);
    const duplicate = await f.post("/api/ai/revise", { sourceId: original.design.id, instruction: "Make everything red" }, cookie);
    assert.equal(duplicate.status, 200);
    assert.equal(f.calls.length, 2);
    const row = await f.db.prepare("SELECT instruction FROM ai_designs WHERE slot=3").first<{ instruction: string }>();
    assert.equal(row?.instruction, "Make the flowers blue");
  });

  it("does not let an interrupted old attempt overwrite its completed retry", async (context) => {
    const f = await fixture(context);
    const { cookie, id } = await f.start();
    const replacement = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 42]).toString("base64");
    f.provider(200, generated(), 450);
    f.provider(200, generated(replacement), 20);
    const first = f.post("/api/ai/generate", { slot: 0 }, cookie);
    await waitFor(() => f.calls.length === 1);
    await f.db.prepare("UPDATE ai_designs SET updated_at=? WHERE session_id=?").bind(Date.now() - 360_000, id).run();
    await f.get("/api/ai/session", cookie);
    const retry = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.equal(retry.status, 200, await retry.clone().text());
    assert.equal((await first).status, 409);
    const latest = await retry.json() as { design: { imageUrl: string } };
    const image = await f.get(latest.design.imageUrl, cookie);
    assert.equal(Buffer.from(await image.arrayBuffer()).toString("base64"), replacement);
    assert.equal(f.calls.length, 2);
  });

  it("clears the pending state when a daily-budget storage operation fails", async (context) => {
    const f = await fixture(context);
    const { cookie } = await f.start();
    await f.db.exec("DROP TABLE ai_daily_usage;");
    const response = await f.post("/api/ai/generate", { slot: 0 }, cookie);
    assert.equal(response.status, 502);
    assert.equal((await f.db.prepare("SELECT status FROM ai_designs").first<{ status: string }>())?.status, "failed");
    assert.equal(f.calls.length, 0);
  });

  it("keeps completed downloads accessible while new generation is paused", async (context) => {
    const f = await fixture(context, "32", "false");
    const id = randomUUID();
    const designId = randomUUID();
    const token = randomBytes(32).toString("hex");
    const cookie = `gc_ai_session=${token}`;
    const now = Date.now();
    await f.db.prepare("INSERT INTO ai_sessions(id,token_hash,visitor_key,prompt,style,created_at,expires_at) VALUES(?,?,?,?,?,?,?)")
      .bind(id, createHash("sha256").update(token).digest("hex"), "test-visitor", "Existing artwork", "custom", now, now + 60_000).run();
    await f.db.prepare("INSERT INTO ai_designs(id,session_id,slot,status,attempts,image_key,created_at,updated_at) VALUES(?,?,0,'complete',1,?,?,?)")
      .bind(designId, id, "test-result", now, now).run();
    await f.bucket.put("test-result", Buffer.from(png, "base64"), { httpMetadata: { contentType: "image/png" } });
    const session = await (await f.get("/api/ai/session", cookie)).json() as { enabled: boolean; session: { id: string } };
    assert.equal(session.enabled, false);
    assert.equal(session.session.id, id);
    assert.equal((await f.get(`/api/ai/artwork/${designId}`, cookie)).status, 200);
    assert.equal((await f.post("/api/ai/generate", { slot: 1 }, cookie)).status, 503);
    assert.equal(f.calls.length, 0);
    await f.db.prepare("UPDATE ai_sessions SET expires_at=? WHERE id=?").bind(now - 1, id).run();
    assert.equal((await f.get(`/api/ai/artwork/${designId}`, cookie)).status, 401);
    const expired = await (await f.get("/api/ai/session", cookie)).json() as { session: null };
    assert.equal(expired.session, null);
  });
});
