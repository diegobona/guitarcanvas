import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { before, describe, it, type TestContext } from "node:test";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare, Response as MiniflareResponse } from "miniflare";

const origin = "https://guitarcanvas.test";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW0kAAAAASUVORK5CYII=";
const purchaseMessage = "AI generation requires a design pack. Sales are not open yet.";
const writePaths = ["/api/ai/session", "/api/ai/generate", "/api/ai/revise"];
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

async function fixture(context: TestContext, enabled = "true", previewStatus = 200) {
  const calls: string[] = [];
  const previewCalls: number[] = [];
  const previewBytes = new Uint8Array([255, 216, 255, 224, 0, 1, 255, 217]);
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: "2026-12-02",
    outboundService: async (request) => {
      calls.push(request.url);
      assert.fail("Closed sales must never call an external AI provider");
    },
    d1Databases: ["AI_DB"], r2Buckets: ["AI_IMAGES"],
    serviceBindings: { AI_PREVIEW: async (request) => {
      assert.equal(request.method, "POST");
      assert.equal(request.headers.get("content-type"), "image/png");
      previewCalls.push((await request.arrayBuffer()).byteLength);
      return new MiniflareResponse(previewBytes, { status: previewStatus, headers: { "Content-Type": "image/jpeg" } });
    } },
    // A stale enabled setting or an advertised checkout cannot authorize generation.
    bindings: { AI_ENABLED: enabled, AI_DAILY_IMAGE_LIMIT: "32", DESIGN_PACK_ORDERS_OPEN: "true", OPENAI_BASE_URL: "https://api.tu-zi.com/v1", OPENAI_API_KEY: "test-only-provider-key", AI_SESSION_SECRET: "test-only-session-secret" },
  }));
  context.after(async () => { await mf.dispose(); });
  const db = await mf.getD1Database("AI_DB");
  const bucket = await mf.getR2Bucket("AI_IMAGES");
  await db.batch(migration.split(";").map((statement) => statement.trim()).filter(Boolean).map((statement) => db.prepare(statement)));
  const post = (path: string, body: unknown, cookie = "") => mf.dispatchFetch(origin + path, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie, "CF-Connecting-IP": "203.0.113.1" }, body: JSON.stringify(body),
  });
  const get = (path: string, cookie = "", headers: Record<string, string> = {}) => mf.dispatchFetch(origin + path, { headers: { Cookie: cookie, ...headers } });
  async function seedSession() {
    const id = randomUUID();
    const designId = randomUUID();
    const imageKey = `${id}/${designId}/attempt-1`;
    const token = randomBytes(32).toString("hex");
    const cookie = `gc_ai_session=${token}`;
    const now = Date.now();
    await db.prepare("INSERT INTO ai_sessions(id,token_hash,visitor_key,prompt,style,created_at,expires_at) VALUES(?,?,?,?,?,?,?)")
      .bind(id, createHash("sha256").update(token).digest("hex"), `legacy-${id}`, "Existing artwork", "custom", now, now + 60_000).run();
    await db.prepare("INSERT INTO ai_designs(id,session_id,slot,status,attempts,image_key,created_at,updated_at) VALUES(?,?,0,'complete',1,?,?,?)")
      .bind(designId, id, imageKey, now, now).run();
    await bucket.put(imageKey, Buffer.from(png, "base64"), { httpMetadata: { contentType: "image/png" } });
    return { id, designId, cookie, imageUrl: `/api/ai/artwork/${designId}`, previewUrl: `/api/ai/artwork/${designId}?preview=1` };
  }
  return { mf, db, bucket, calls, previewCalls, previewBytes, post, get, seedSession };
}

describe("AI Pages API: purchase required, with legacy downloads", () => {
  for (const enabled of ["true", "false"]) {
    it(`denies every anonymous generation route before storage/provider use when AI_ENABLED=${enabled}`, async (context) => {
      const f = await fixture(context, enabled);
      for (const path of writePaths) {
        const response = await f.post(path, { prompt: "Blue wave artwork", style: "custom", slot: 0, instruction: "More blue", sourceId: randomUUID() });
        assert.equal(response.status, 402);
        assert.deepEqual(await response.json(), { error: "PURCHASE_REQUIRED", message: purchaseMessage });
        assert.equal(response.headers.get("Set-Cookie"), null);
      }
      assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_sessions").first<{ count: number }>())?.count, 0);
      assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_designs").first<{ count: number }>())?.count, 0);
      assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_daily_usage").first<{ count: number }>())?.count, 0);
      assert.equal((await f.bucket.list()).objects.length, 0);
      assert.equal(f.calls.length, 0);
    });
  }

  it("does not treat an old trial cookie or client-supplied payment claims as a purchase", async (context) => {
    const f = await fixture(context);
    const owner = await f.seedSession();
    const responses = await Promise.all(writePaths.map(path => f.post(path, {
      prompt: "Blue wave artwork", style: "custom", slot: 1, instruction: "More blue", sourceId: owner.designId,
      paid: true, paymentStatus: "paid", orderId: "client-forged-order", checkoutSessionId: "client-forged-session",
    }, owner.cookie)));
    for (const response of responses) {
      assert.equal(response.status, 402);
      assert.equal((await response.json() as { error: string }).error, "PURCHASE_REQUIRED");
    }
    const designs = await f.db.prepare("SELECT id,status,attempts FROM ai_designs").all();
    assert.deepEqual(designs.results, [{ id: owner.designId, status: "complete", attempts: 1 }]);
    assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_sessions").first<{ count: number }>())?.count, 1);
    assert.equal((await f.db.prepare("SELECT COUNT(*) AS count FROM ai_daily_usage").first<{ count: number }>())?.count, 0);
    assert.equal((await f.bucket.list()).objects.length, 1);
    assert.equal(f.calls.length, 0);
  });

  it("rejects cross-origin writes and non-JSON requests before the purchase gate", async (context) => {
    const f = await fixture(context);
    for (const path of writePaths) {
      const foreign = await f.mf.dispatchFetch(origin + path, { method: "POST", headers: { Origin: "https://other.test", "Content-Type": "application/json" }, body: "{}" });
      assert.equal(foreign.status, 403);
      const notJson = await f.mf.dispatchFetch(origin + path, { method: "POST", headers: { Origin: origin, "Content-Type": "text/plain" }, body: "{}" });
      assert.equal(notJson.status, 415);
    }
    assert.equal(f.calls.length, 0);
  });

  it("keeps unsupported methods and unknown routes distinct from a purchase requirement", async (context) => {
    const f = await fixture(context);
    assert.equal((await f.get("/api/ai/generate")).status, 405);
    assert.equal((await f.get("/api/ai/not-found")).status, 404);
    assert.equal((await f.post("/api/ai/not-found", {})).status, 404);
    assert.equal(f.calls.length, 0);
  });

  it("reports generation closed while restoring only the owning browser's saved session", async (context) => {
    const f = await fixture(context);
    const owner = await f.seedSession();
    const other = await f.seedSession();
    for (const current of [owner, other]) {
      const recovered = await (await f.get("/api/ai/session", current.cookie)).json() as { enabled: boolean; message: string; session: { id: string; designs: { id: string }[] } };
      assert.equal(recovered.enabled, false);
      assert.equal(recovered.message, purchaseMessage);
      assert.equal(recovered.session.id, current.id);
      assert.equal(recovered.session.designs[0].id, current.designId);
    }
    const absent = await (await f.get("/api/ai/session", "gc_ai_session=forged")).json() as { enabled: boolean; session: null };
    assert.equal(absent.enabled, false);
    assert.equal(absent.session, null);
    assert.equal(f.calls.length, 0);
  });

  it("keeps existing original images private and downloadable while sales are closed", async (context) => {
    const f = await fixture(context, "false");
    const owner = await f.seedSession();
    const other = await f.seedSession();
    const image = await f.get(owner.imageUrl, owner.cookie);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("Cross-Origin-Resource-Policy"), "same-origin");
    assert.match(image.headers.get("Cache-Control")!, /private, max-age=\d+, must-revalidate/);
    assert.equal(image.headers.get("Vary"), "Cookie");
    assert.equal(Buffer.from(await image.arrayBuffer()).toString("base64"), png);
    assert.equal((await f.get(owner.imageUrl, other.cookie)).status, 404);
    assert.equal((await f.get(owner.imageUrl)).status, 401);
    assert.equal(f.calls.length, 0);
  });

  it("creates and reuses small private previews without calling the AI provider", async (context) => {
    const f = await fixture(context);
    const owner = await f.seedSession();
    const first = await f.get(owner.previewUrl, owner.cookie);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("Content-Type"), "image/jpeg");
    assert.deepEqual(new Uint8Array(await first.arrayBuffer()), f.previewBytes);
    const second = await f.get(owner.previewUrl, owner.cookie);
    assert.deepEqual(new Uint8Array(await second.arrayBuffer()), f.previewBytes);
    assert.equal(f.previewCalls.length, 1);
    const original = await f.get(owner.imageUrl, owner.cookie);
    assert.equal(original.headers.get("Content-Type"), "image/png");
    assert.equal(Buffer.from(await original.arrayBuffer()).toString("base64"), png);
    assert.equal(f.calls.length, 0);
  });

  it("revalidates ownership before serving a cached preview or a 304", async (context) => {
    const f = await fixture(context);
    const owner = await f.seedSession();
    const other = await f.seedSession();
    const image = await f.get(owner.previewUrl, owner.cookie);
    const etag = image.headers.get("ETag");
    assert.ok(etag);
    assert.equal(image.headers.get("Vary"), "Cookie");
    assert.equal(Number(image.headers.get("Content-Length")), f.previewBytes.length);
    assert.equal((await f.get(owner.previewUrl, owner.cookie, { "If-None-Match": etag })).status, 304);
    assert.equal((await f.get(owner.previewUrl, other.cookie, { "If-None-Match": etag })).status, 404);
    assert.equal((await f.get(owner.previewUrl, "", { "If-None-Match": etag })).status, 401);
    assert.equal(f.previewCalls.length, 1);
    assert.equal(f.calls.length, 0);
  });

  it("keeps original images available when preview transformation fails", async (context) => {
    const f = await fixture(context, "false", 503);
    const owner = await f.seedSession();
    const response = await f.get(owner.previewUrl, owner.cookie);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "image/png");
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("base64"), png);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.equal(f.previewCalls.length, 1);
    assert.equal(f.calls.length, 0);
  });

  it("expires saved access without deleting retained artwork", async (context) => {
    const f = await fixture(context, "false");
    const owner = await f.seedSession();
    await f.db.prepare("UPDATE ai_sessions SET expires_at=? WHERE id=?").bind(Date.now() - 1, owner.id).run();
    assert.equal((await f.get(owner.imageUrl, owner.cookie)).status, 401);
    const expired = await (await f.get("/api/ai/session", owner.cookie)).json() as { enabled: boolean; session: null };
    assert.equal(expired.enabled, false);
    assert.equal(expired.session, null);
    assert.equal((await f.bucket.list()).objects.length, 1);
    assert.equal(f.calls.length, 0);
  });
});
