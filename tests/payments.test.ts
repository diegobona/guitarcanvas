import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { before, describe, it, type TestContext } from "node:test";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions, Response as MFResponse } from "miniflare";
import type Stripe from "stripe";
import type { PaidAccount, PaidDesign, PaymentStatus } from "../lib/payments/contracts";

const origin = "https://guitarcanvas.test";
const secret = "whsec_fixture_only";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW0kAAAAASUVORK5CYII=";
let script: string;
let migration: string;
before(async () => {
  const bundle = await build({ stdin: { contents: 'import { handlePayments, reconcileLocalPayments } from "./lib/payments/server"; export default {async fetch(request,env){if(new URL(request.url).pathname==="/fixture-reconcile"){await reconcileLocalPayments(env);return new Response("ok");}return handlePayments(request,env)}}', resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "esm", platform: "browser", target: "es2022" });
  script = bundle.outputFiles[0].text;
  migration = await readFile("migrations/0002_paid_designs.sql", "utf8") + "\n" + await readFile("migrations/0003_payment_refunds.sql", "utf8");
});
const input = () => ({ requestId: randomUUID(), prompt: "Blue ocean waves", style: "custom" });

async function fixture(context: TestContext, overrides: Record<string, string> = {}) {
  const sessions = new Map<string, Stripe.Checkout.Session>();
  const refunds = new Map<string, Array<{amount: number; status: string}>>();
  const creates: URLSearchParams[] = [];
  const provider = { count: 0, fail: false, wait: undefined as Promise<void> | undefined, bodies: [] as unknown[] };
  const reply = (value: unknown, status = 200) => new MFResponse(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: "2026-12-02", compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["AI_DB"], r2Buckets: ["AI_IMAGES"],
    bindings: { PAYMENTS_ENABLED: "true", AI_ENABLED: "true", AI_DAILY_IMAGE_LIMIT: "100", OPENAI_API_KEY: "fixture-provider", OPENAI_BASE_URL: "https://api.tu-zi.com/v1", STRIPE_SECRET_KEY: "sk_live_fixture", STRIPE_PRICE_ID: "price_fixture", STRIPE_ACCOUNT_ID: "acct_fixture", STRIPE_EXPECT_LIVE: "true", STRIPE_WEBHOOK_SECRET: secret, LOCAL_PAYMENT_POLLING: "true", ...overrides },
    outboundService: async request => {
      const url = new URL(request.url);
      if (url.hostname === "api.stripe.com") {
        if (url.pathname === "/v1/refunds") return reply({data: refunds.get(url.searchParams.get("payment_intent")!) ?? [], has_more: false});
        if (url.pathname === "/v1/checkout/sessions" && request.method === "GET") return reply({data: [...sessions.values()].filter(s => s.payment_intent === url.searchParams.get("payment_intent")), has_more: false});
        if (url.pathname === "/v1/account") return reply({ id: "acct_fixture", charges_enabled: true });
        if (url.pathname === "/v1/prices/price_fixture") return reply({ id: "price_fixture", active: true, type: "one_time", currency: "usd", unit_amount: 990, livemode: true });
        if (url.pathname === "/v1/checkout/sessions" && request.method === "POST") {
          const params = new URLSearchParams(await request.text()); creates.push(params);
          assert.match(request.headers.get("Idempotency-Key") ?? "", /^guitarcanvas-checkout-/);
          const id = `cs_live_${randomUUID().replaceAll("-", "")}`;
          const session = { id, url: `https://checkout.stripe.com/c/pay/${id}`, mode: "payment", status: "open", payment_status: "unpaid", livemode: true, currency: "usd", amount_total: 990, client_reference_id: params.get("client_reference_id"), metadata: { app: params.get("metadata[app]"), scope: params.get("metadata[scope]"), order_id: params.get("metadata[order_id]") }, line_items: { data: [{ price: { id: params.get("line_items[0][price]") }, quantity: 1 }], has_more: false } } as unknown as Stripe.Checkout.Session;
          session.payment_intent = `pi_${id}`;
          sessions.set(id, session); return reply(session);
        }
        const session = sessions.get(url.pathname.split("/").at(-1)!);
        if (session && request.method === "GET") return reply(session);
        assert.fail(`Unexpected Stripe operation ${request.method} ${url.pathname}`);
      }
      assert.equal(url.hostname, "api.tu-zi.com");
      provider.count++; provider.bodies.push(await request.json());
      if (provider.wait) await provider.wait;
      if (provider.fail) return reply({ error: { message: "secret upstream diagnostic must not leak" } }, 500);
      return reply({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: png } }] }, finishReason: "STOP" }] });
    },
  }));
  context.after(() => mf.dispose());
  const db = await mf.getD1Database("AI_DB");
  const bucket = await mf.getR2Bucket("AI_IMAGES");
  await db.batch(migration.split(";").map(s => s.trim()).filter(Boolean).map(s => db.prepare(s)));
  const post = (path: string, body: unknown, cookie = "") => mf.dispatchFetch(origin + "/api/payments/" + path, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(body) });
  const get = (path: string, cookie = "") => mf.dispatchFetch(origin + "/api/payments/" + path, { headers: { Cookie: cookie } });
  const state = async (cookie: string) => (await (await get("status", cookie)).json()) as PaymentStatus;
  async function guest() {
    const response = await post("guest", {}); assert.equal(response.status, 201);
    const setCookie = response.headers.get("Set-Cookie")!;
    assert.match(setCookie, /HttpOnly; SameSite=Lax; Path=\/api\/payments/); assert.match(setCookie, /Secure/);
    return setCookie.split(";")[0];
  }
  async function checkout(cookie: string, requestId = randomUUID()) {
    const response = await post("checkout", { requestId, amount: 1, credits: 900 }, cookie);
    assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
    const { url } = await response.json() as { url: string };
    return sessions.get(url.split("/").at(-1)!)!;
  }
  async function webhook(session: Stripe.Checkout.Session | {payment_intent: string}, type = "checkout.session.completed", options = { signed: true, livemode: true, timestamp: Math.floor(Date.now() / 1000) }) {
    const raw = JSON.stringify({ id: `evt_${randomUUID()}`, type, livemode: options.livemode, data: { object: session } });
    const signature = createHmac("sha256", options.signed ? secret : "wrong").update(`${options.timestamp}.${raw}`).digest("hex");
    return mf.dispatchFetch(origin + "/api/payments/webhook", { method: "POST", headers: { "Stripe-Signature": `t=${options.timestamp},v1=${signature}` }, body: raw });
  }
  async function paid(cookie: string) {
    const session = await checkout(cookie); session.payment_status = "paid"; session.status = "complete";
    const response = await post("confirm", { sessionId: session.id }, cookie); assert.equal(response.status, 200);
    return session;
  }
  return { mf, db, bucket, provider, creates, sessions, refunds, post, get, state, guest, checkout, webhook, paid };
}

describe("Guest Stripe checkout and paid generation ledger", () => {
  it("returns to the originating category from Checkout with a fallback for unknown paths", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    for (const [returnPath, expected] of [
      ["/telecaster-pickguard-designer/", "/telecaster-pickguard-designer/"],
      ["/strat-pickguard-designer", "/strat-pickguard-designer/"],
      ["//outside.example/", "/"],
    ]) {
      const response = await f.post("checkout", { requestId: randomUUID(), returnPath }, cookie);
      assert.equal(response.status, 200);
      const params = f.creates.at(-1)!;
      assert.equal(params.get("success_url"), `${origin}${expected}?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
      assert.equal(params.get("cancel_url"), `${origin}${expected}?checkout=cancelled`);
    }
  });

  it("revokes a refunded pack without charging its past usage to a new pack", async t => {
    const f = await fixture(t); const cookie = await f.guest(); const first = await f.paid(cookie);
    const made = await (await f.post("generate", input(), cookie)).json() as {design: PaidDesign};
    const second = await f.paid(cookie);
    f.refunds.set(first.payment_intent as string, [{amount:990,status:"succeeded"}]);
    for (let i=0;i<2;i++) assert.equal((await f.webhook({payment_intent:first.payment_intent as string},"refund.updated")).status,200);
    await f.webhook(first); // A late payment-completed event cannot restore refunded credits.
    assert.equal((await f.state(cookie)).account?.remaining,6);
    assert.equal((await f.get(`artwork/${made.design.id}`,cookie)).status,200);
    f.refunds.set(second.payment_intent as string,[{amount:990,status:"succeeded"}]);
    assert.equal((await f.post("generate",input(),cookie)).status,402); // Missing webhook: pre-spend reconciliation.
    assert.equal((await f.state(cookie)).account?.remaining,0);
    assert.equal(f.provider.count,1);
    const confirmation = await (await f.post("confirm",{sessionId:first.id},cookie)).json() as {paid:boolean;refunded:boolean};
    assert.equal(confirmation.refunded,true); assert.equal(confirmation.paid,false);
  });

  it("uses canonical partial refund state and restores failed or canceled refund holds", async t => {
    const f=await fixture(t);const cookie=await f.guest();const session=await f.paid(cookie);
    f.refunds.set(session.payment_intent as string,[{amount:495,status:"pending"}]);
    await f.webhook({payment_intent:session.payment_intent as string},"refund.created");
    assert.equal((await f.state(cookie)).account?.remaining,3);
    assert.equal((await f.post("generate",input(),cookie)).status,200);
    f.refunds.set(session.payment_intent as string,[{amount:495,status:"failed"}]);
    await f.webhook({payment_intent:session.payment_intent as string},"refund.failed");
    assert.equal((await f.state(cookie)).account?.remaining,5);
    f.refunds.set(session.payment_intent as string,[{amount:495,status:"canceled"}]);
    await f.webhook({payment_intent:session.payment_intent as string},"refund.updated");
    assert.equal((await f.state(cookie)).account?.remaining,5);
  });

  it("handles refunds before fulfillment and fences an image already generating", async t => {
    const f=await fixture(t);const cookie=await f.guest();const session=await f.checkout(cookie);
    session.payment_status="paid";
    f.refunds.set(session.payment_intent as string,[{amount:990,status:"succeeded"}]);
    await f.webhook({payment_intent:session.payment_intent as string},"charge.refunded");
    await f.webhook(session);assert.equal((await f.state(cookie)).account?.remaining,0);
    const next=await f.paid(cookie);
    let release!:()=>void;f.provider.wait=new Promise(resolve=>{release=resolve;});
    const pending=f.post("generate",input(),cookie);
    while(!f.provider.count) await new Promise(resolve=>setTimeout(resolve,10));
    f.refunds.set(next.payment_intent as string,[{amount:990,status:"succeeded"}]);
    await f.webhook({payment_intent:next.payment_intent as string},"refund.updated");
    release();assert.equal((await pending).status,409);
    assert.equal((await f.state(cookie)).account?.remaining,0);
    assert.equal((await f.bucket.list()).objects.length,0);
  });

  it("gates anonymous/unpaid calls, rejects cross-origin writes, and never trusts browser payment claims", async t => {
    const f = await fixture(t); const cookie = await f.guest();
    assert.equal((await f.post("generate", input())).status, 401);
    assert.equal((await f.post("generate", { ...input(), paid: true, remaining: 6 }, cookie)).status, 402);
    const foreign = await f.mf.dispatchFetch(origin + "/api/payments/checkout", { method: "POST", headers: { Origin: "https://evil.test", "Content-Type": "application/json", Cookie: cookie }, body: "{}" });
    assert.equal(foreign.status, 403);
    assert.equal((await f.get("checkout", cookie)).status, 405);
    assert.equal(f.provider.count, 0);
  });

  it("creates a fixed $9.90 one-time checkout and reuses retries of the same purchase", async t => {
    const f = await fixture(t); const cookie = await f.guest(); const key = randomUUID();
    const first = await f.checkout(cookie, key); const second = await f.checkout(cookie, key);
    assert.equal(first.id, second.id); assert.equal(f.creates.length, 1);
    const params = f.creates[0];
    assert.equal(params.get("mode"), "payment"); assert.equal(params.get("line_items[0][price]"), "price_fixture"); assert.equal(params.get("line_items[0][quantity]"), "1");
    assert.equal(params.get("metadata[credits]"), "6"); assert.equal(params.get("adaptive_pricing[enabled]"), "false");
    assert.equal((await f.state(cookie)).account?.total, 0);
    assert.equal((await f.post("confirm", { sessionId: first.id }, await f.guest())).status, 404);
    assert.equal((await f.post("confirm", { sessionId: first.id }, cookie)).status, 200);
    assert.equal((await f.state(cookie)).account?.total, 0);
  });

  it("grants exactly six after verified payment across concurrent callbacks and return-page retries", async t => {
    const f = await fixture(t); const cookie = await f.guest(); const session = await f.checkout(cookie);
    assert.equal((await f.webhook(session)).status, 200);
    assert.equal((await f.state(cookie)).account?.total, 0);
    session.payment_status = "paid"; session.status = "complete";
    const results = await Promise.all([f.webhook(session), f.webhook(session, "checkout.session.async_payment_succeeded"), f.post("confirm", { sessionId: session.id }, cookie)]);
    results.forEach(r => assert.equal(r.status, 200));
    assert.equal((await f.state(cookie)).account?.remaining, 6);
    await f.webhook(session, "checkout.session.expired"); await f.webhook(session, "checkout.session.async_payment_failed");
    assert.equal((await f.state(cookie)).account?.total, 6);
    await f.paid(cookie); assert.equal((await f.state(cookie)).account?.total, 12);
  });

  it("rejects forged signatures, expired signatures, wrong live mode, amount and price", async t => {
    const f = await fixture(t); const cookie = await f.guest(); const session = await f.checkout(cookie); session.payment_status = "paid";
    const now = Math.floor(Date.now() / 1000);
    for (const options of [{ signed: false, livemode: true, timestamp: now }, { signed: true, livemode: true, timestamp: now - 600 }, { signed: true, livemode: false, timestamp: now }]) assert.equal((await f.webhook(session, "checkout.session.completed", options)).status, 400);
    session.amount_total = 1; assert.equal((await f.webhook(session)).status, 400); session.amount_total = 990;
    session.line_items!.data[0].price!.id = "wrong_price"; assert.equal((await f.webhook(session)).status, 400);
    assert.equal((await f.state(cookie)).account?.total, 0); assert.equal(f.provider.count, 0);
  });

  it("spends once per successful image, makes retries idempotent and blocks image seven", async t => {
    const f = await fixture(t); const cookie = await f.guest(); await f.paid(cookie);
    let first: PaidDesign | undefined;
    for (let i = 0; i < 6; i++) {
      const body = input(); const response = await f.post("generate", body, cookie);
      assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
      const data = await response.json() as { design: PaidDesign; account: PaidAccount }; first ??= data.design;
      assert.equal(data.design.status, "complete"); assert.equal(data.account.remaining, 5 - i);
      const retry = await f.post("generate", body, cookie); assert.equal(retry.status, 200);
      assert.equal((await retry.json() as { design: PaidDesign }).design.id, data.design.id);
      assert.equal((await f.post("generate", { ...body, prompt: "different artwork" }, cookie)).status, 409);
    }
    assert.equal(f.provider.count, 6); assert.equal((await f.post("generate", input(), cookie)).status, 402); assert.equal(f.provider.count, 6);
    const image = await f.get(`artwork/${first!.id}`, cookie);
    assert.equal(image.status, 200); assert.match(image.headers.get("Cache-Control")!, /^private/); assert.match(image.headers.get("Content-Disposition")!, /\.png"/);
    assert.equal(Buffer.from(await image.arrayBuffer()).toString("base64"), png);
    assert.equal((await f.get(`artwork/${first!.id}`, await f.guest())).status, 404);
    assert.equal((await f.get(`artwork/${first!.id}`)).status, 401);
    assert.equal((await f.state(cookie)).account?.designs.filter(d => d.status === "complete").length, 6);
  });

  it("returns a failed generation's credit and uses an owned source for refinement", async t => {
    const f = await fixture(t); const cookie = await f.guest(); await f.paid(cookie);
    f.provider.fail = true;
    const failed = await f.post("generate", input(), cookie); assert.equal(failed.status, 502); assert.doesNotMatch(await failed.text(), /secret upstream/);
    assert.equal((await f.state(cookie)).account?.remaining, 6);
    f.provider.fail = false;
    const first = await (await f.post("generate", input(), cookie)).json() as { design: PaidDesign };
    assert.equal((await f.post("generate", { ...input(), sourceId: first.design.id }, await f.guest())).status, 404);
    assert.equal((await f.post("generate", { ...input(), sourceId: first.design.id }, cookie)).status, 200);
    assert.match(JSON.stringify(f.provider.bodies.at(-1)), /inlineData|inline_data/);
    assert.equal((await f.state(cookie)).account?.remaining, 4);
  });

  it("reserves atomically so concurrent requests cannot both spend the final credit", async t => {
    const f = await fixture(t); const cookie = await f.guest(); await f.paid(cookie);
    for (let i = 0; i < 5; i++) assert.equal((await f.post("generate", input(), cookie)).status, 200);
    let release!: () => void;
    f.provider.wait = new Promise(resolve => { release = resolve; });
    const jobs = [f.post("generate", input(), cookie), f.post("generate", input(), cookie)];
    const loser = await Promise.race(jobs); assert.ok([402, 409].includes(loser.status));
    assert.equal((await f.state(cookie)).account?.reserved, 1);
    release(); const completed = await Promise.all(jobs); assert.equal(completed.filter(r => r.status === 200).length, 1);
    assert.equal((await f.state(cookie)).account?.remaining, 0); assert.equal(f.provider.count, 6);
  });

  it("releases interrupted requests and fences off late provider responses", async t => {
    const f = await fixture(t); const cookie = await f.guest(); await f.paid(cookie);
    let release!: () => void; let started!: () => void;
    const began = new Promise<void>(resolve => { started = resolve; });
    f.provider.wait = new Promise(resolve => { release = resolve; });
    const pending = f.post("generate", input(), cookie);
    const timer = setInterval(() => { if (f.provider.count) { clearInterval(timer); started(); } }, 10);
    await began;
    await f.db.prepare("UPDATE paid_generations SET updated_at=? WHERE status='pending'").bind(Date.now() - 360_000).run();
    assert.equal((await f.state(cookie)).account?.remaining, 6);
    release(); assert.equal((await pending).status, 409);
    assert.equal((await f.bucket.list()).objects.length, 0);
    assert.equal((await f.state(cookie)).account?.remaining, 6);
  });

  it("keeps credits when daily capacity is exhausted", async t => {
    const f = await fixture(t, { AI_DAILY_IMAGE_LIMIT: "1" }); const cookie = await f.guest(); await f.paid(cookie);
    assert.equal((await f.post("generate", input(), cookie)).status, 200);
    assert.equal((await f.post("generate", input(), cookie)).status, 429);
    assert.equal((await f.state(cookie)).account?.remaining, 5); assert.equal(f.provider.count, 1);
  });

  it("reconciles a real-payment return lost by the browser using canonical Stripe data", async t => {
    const f = await fixture(t); const cookie = await f.guest(); const session = await f.checkout(cookie);
    await f.mf.dispatchFetch(origin + "/fixture-reconcile"); assert.equal((await f.state(cookie)).account?.remaining, 0);
    session.payment_status = "paid";
    await f.mf.dispatchFetch(origin + "/fixture-reconcile"); await f.mf.dispatchFetch(origin + "/fixture-reconcile");
    assert.equal((await f.state(cookie)).account?.remaining, 6);
  });

  it("requires webhook configuration on public hosts and never shares guest access across Stripe modes", async t => {
    const f = await fixture(t, { STRIPE_WEBHOOK_SECRET: "" });
    assert.equal((await f.state("")).enabled, false); assert.equal((await f.post("guest", {})).status, 503);
    const g = await fixture(t); const cookie = await g.guest(); await g.paid(cookie);
    // Switching modes must not turn a test guest token into access to live purchases.
    const row = await g.db.prepare("SELECT id,token_hash FROM paid_guests LIMIT 1").first<{ id: string; token_hash: string }>();
    assert.ok(row);
    const { createHash } = await import("node:crypto");
    const token = cookie.split("=")[1];
    await g.db.prepare("UPDATE paid_guests SET token_hash=? WHERE id=?").bind(createHash("sha256").update(`test:${token}`).digest("hex"), row.id).run();
    assert.equal((await g.state(cookie)).account, null);
  });

  it("ignores local purchase events at the production destination", async t => {
    const f = await fixture(t, { LOCAL_PAYMENT_POLLING: "false" }); const cookie = await f.guest(); const session = await f.checkout(cookie);
    session.payment_status = "paid"; session.metadata!.scope = "local";
    assert.equal((await f.webhook(session)).status, 200);
    assert.equal((await f.state(cookie)).account?.total, 0);
    assert.equal((await f.post("confirm", { sessionId: session.id }, cookie)).status, 400);
  });
});
