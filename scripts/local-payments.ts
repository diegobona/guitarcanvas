import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { randomUUID } from "node:crypto";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

export async function createLocalPayments() {
  const variables = parseEnv(await readFile(".dev.vars", "utf8"));
  const internalToken = randomUUID();
  const bundle = await build({ stdin: { contents: `import { handlePayments, reconcileLocalPayments } from "./lib/payments/server"; import { handleAuth } from "./lib/auth/server"; export default {async fetch(request,env){if(new URL(request.url).pathname==="/internal/reconcile" && request.headers.get("Authorization")===${JSON.stringify(internalToken)}) {await reconcileLocalPayments(env);return new Response("ok");} return new URL(request.url).pathname.startsWith("/api/auth/") ? handleAuth(request,env) : handlePayments(request,env)}}`, resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "esm", platform: "browser", target: "es2022" });
  const runtime = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: bundle.outputFiles[0].text, compatibilityDate: "2026-12-02", compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["AI_DB"], r2Buckets: ["AI_IMAGES"],
    d1Persist: "build/local-ai/payment-state/d1", r2Persist: "build/local-ai/payment-state/r2",
    bindings: { ...variables, OPENAI_BASE_URL: "https://api.tu-zi.com/v1", LOCAL_PAYMENT_POLLING: "true", GOOGLE_AUTH_ENABLED: "true" },
  }));
  const database = await runtime.getD1Database("AI_DB");
  const migration = await readFile("migrations/0002_paid_designs.sql", "utf8");
  await database.batch(migration.split(";").map(s => s.trim()).filter(Boolean).map(s => database.prepare(s)));
  const columns = await database.prepare("PRAGMA table_info(paid_orders)").all<{name: string}>();
  if (!columns.results.some(column => column.name === "refund_amount")) {
    const refunds = await readFile("migrations/0003_payment_refunds.sql", "utf8");
    await database.batch(refunds.split(";").map(s => s.trim()).filter(Boolean).map(s => database.prepare(s)));
  }
  const guestColumns = await database.prepare("PRAGMA table_info(paid_guests)").all<{name: string}>();
  if (!guestColumns.results.some(column => column.name === "user_id")) {
    const auth = await readFile("migrations/0004_google_auth.sql", "utf8");
    await database.batch(auth.split(";").map(s => s.trim()).filter(Boolean).map(s => database.prepare(s)));
  }
  const orders = await database.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='paid_orders'").first<{ sql: string }>();
  if (!orders?.sql.includes("paid_orders_pack")) {
    const packs = await readFile("migrations/0005_design_pack_tiers.sql", "utf8");
    await database.batch(packs.split(";").map(s => s.trim()).filter(Boolean).map(s => database.prepare(s)));
  }
  let reconciling = false;
  const reconcile = async () => {
    if (reconciling) return;
    reconciling = true;
    try { const result = await runtime.dispatchFetch("http://127.0.0.1/internal/reconcile", { headers: { Authorization: internalToken } }); await result.body?.cancel(); }
    catch { console.error("Local payment reconciliation will retry."); }
    finally { reconciling = false; }
  };
  const timer = setInterval(() => { void reconcile(); }, 30_000);
  void reconcile();
  return {
    fetch: async (request: Request) => {
      const reader = request.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader) while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 4 * 1024 * 1024 + 8192) { await reader.cancel(); return Response.json({ message: "Request is too large." }, { status: 413 }); }
        chunks.push(chunk.value);
      }
      const body = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
      const response = await runtime.dispatchFetch(request.url, { method: request.method, headers: Object.fromEntries(request.headers), body: request.method === "GET" ? undefined : body });
      const headers = new Headers(Object.fromEntries(response.headers));
      headers.delete("set-cookie");
      for (const value of response.headers.getSetCookie()) headers.append("Set-Cookie", value);
      return new Response(await response.arrayBuffer(), { status: response.status, headers });
    },
    dispose: async () => { clearInterval(timer); await runtime.dispose(); },
  };
}
