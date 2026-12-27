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
  migration = (await Promise.all(["0002_paid_designs", "0003_payment_refunds", "0004_google_auth", "0005_design_pack_tiers"]
    .map(name => readFile(`migrations/${name}.sql`, "utf8")))).join("\n");
});
const input = () => ({ requestId: randomUUID(), prompt: "Blue ocean waves", style: "custom" });

async function fixture(context: TestContext, overrides: Record<string, string> = {}) {
  const sessions = new Map<string, Stripe.Checkout.Session>();
  const refunds = new Map<string, Array<{amount: number; status: string}>>();
  const creates: URLSearchParams[] = [];
  const prices = [
    { id: "price_fixture", unit_amount: 990, images: 6 },
    { id: "price_plus", unit_amount: 2990, images: 30 },
    { id: "price_pro", unit_amount: 4990, images: 75 },
  ].map(({ id, unit_amount, images }) => ({
    id, unit_amount, lookup_key: `guitarcanvas_design_pack_usd_${unit_amount}_v1`,
    active: true, type: "one_time", currency: "usd", livemode: true, metadata: { app: "guitarcanvas", images: String(images) },
  }));
  const provider = { count: 0, fail: false, wait: undefined as Promise<void> | undefined, bodies: [] as unknown[] };
  const reply = (value: unknown, status = 200) => new MFResponse(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: "2026-12-02", compatibilityFlags: ["nodejs_compat"],
    d1Databases: ["AI_DB"], r2Buckets: ["AI_IMAGES"],
    bindings: { PAYMENTS_ENABLED: "true", AI_ENABLED: "true", OPENAI_API_KEY: "fixture-provider", OPENAI_BASE_URL: "https://api.tu-zi.com/v1", STRIPE_SECRET_KEY: "sk_live_fixture", STRIPE_PRICE_ID: "price_fixture", STRIPE_ACCOUNT_ID: "acct_fixture", STRIPE_EXPECT_LIVE: "true", STRIPE_WEBHOOK_SECRET: secret, LOCAL_PAYMENT_POLLING: "true", ...overrides },
    outboundService: async request => {
      const url = new URL(request.url);
      if (url.hostname === "api.stripe.com") {
        if (url.pathname === "/v1/refunds") return reply({data: refunds.get(url.searchParams.get("payment_intent")!) ?? [], has_more: false});
        if (url.pathname === "/v1/checkout/sessions" && request.method === "GET") return reply({data: [...sessions.values()].filter(s => s.payment_intent === url.searchParams.get("payment_intent")), has_more: false});
        if (url.pathname === "/v1/account") return reply({ id: "acct_fixture", charges_enabled: true });
        if (url.pathname === "/v1/prices/price_fixture") return reply(prices[0]);
        if (url.pathname === "/v1/prices") {
          const key = url.searchParams.get("lookup_keys[0]") ?? url.searchParams.get("lookup_keys[]");
          assert.ok(key);
          return reply({ data: prices.filter(price => price.lookup_key === key), has_more: false });
        }
        if (url.pathname === "/v1/checkout/sessions" && request.method === "POST") {
          const params = new URLSearchParams(await request.text()); creates.push(params);
          assert.match(request.headers.get("Idempotency-Key") ?? "", /^guitarcanvas-checkout-/);
          const id = `cs_live_${randomUUID().replaceAll("-", "")}`;
          const price = prices.find(p => p.id === params.get("line_items[0][price]"));
          assert.ok(price);
          const metadata = Object.fromEntries([...params.entries()].filter(([k]) => k.startsWith("metadata[")).map(([k, v]) => [k.slice(9, -1), v]));
          const session = {
            id, url: `https://checkout.stripe.com/c/pay/${id}`, mode: "payment", status: "open", payment_status: "unpaid",
            livemode: true, currency: price.currency, amount_total: price.unit_amount, client_reference_id: params.get("client_reference_id"),
            metadata, line_items: { data: [{ price: { id: price.id }, quantity: 1 }], has_more: false },
          } as unknown as Stripe.Checkout.Session;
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
  async function checkout(cookie: string, requestId = randomUUID(), packId?: string) {
    const response = await post("checkout", { requestId, packId, amount: 1, credits: 900, priceId: "price_attacker" }, cookie);
    assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
    const { url } = await response.json() as { url: string };
    return sessions.get(url.split("/").at(-1)!)!;
  }
  async function webhook(session: Stripe.Checkout.Session | {payment_intent: string}, type = "checkout.session.completed", options = { signed: true, livemode: true, timestamp: Math.floor(Date.now() / 1000) }) {
    const raw = JSON.stringify({ id: `evt_${randomUUID()}`, type, livemode: options.livemode, data: { object: session } });
    const signature = createHmac("sha256", options.signed ? secret : "wrong").update(`${options.timestamp}.${raw}`).digest("hex");
    return mf.dispatchFetch(origin + "/api/payments/webhook", { method: "POST", headers: { "Stripe-Signature": `t=${options.timestamp},v1=${signature}` }, body: raw });
  }
  async function paid(cookie: string, packId?: string) {
    const session = await checkout(cookie, randomUUID(), packId); session.payment_status = "paid"; session.status = "complete";
    const response = await post("confirm", { sessionId: session.id }, cookie); assert.equal(response.status, 200);
    return session;
  }
  return { mf, db, bucket, provider, creates, prices, sessions, refunds, post, get, state, guest, checkout, webhook, paid };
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
    const unpaid = await f.post("generate", { ...input(), paid: true, remaining: 6 }, cookie);
    assert.equal(unpaid.status, 402);
    const details = await unpaid.json() as { error: string; message: string };
    assert.equal(details.error, "NO_CREDITS");
    assert.match(details.message, /no images remaining/i);
    assert.doesNotMatch(details.message, /credits?/i);
    const foreign = await f.mf.dispatchFetch(origin + "/api/payments/checkout", { method: "POST", headers: { Origin: "https://evil.test", "Content-Type": "application/json", Cookie: cookie }, body: "{}" });
    assert.equal(foreign.status, 403);
    assert.equal((await f.get("checkout", cookie)).status, 405);
    assert.equal(f.provider.count, 0);
  });

  it("defaults requests from old clients to the original $9.90 pack and reuses retries", async t => {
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
    delete first.metadata!.pack_id; // Already-open sessions from before the tier rollout.
    first.payment_status = "paid";
    assert.equal((await f.webhook(first)).status, 200);
    assert.equal((await f.state(cookie)).account?.remaining, 6);
  });

  it("uses one server-verified price per pack and credits each order once across concurrent payment callbacks", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    let balance = 0;
    for (const [packId, price, amount, images] of [
      ["starter", "price_fixture", 990, 6], ["plus", "price_plus", 2990, 30], ["pro", "price_pro", 4990, 75],
    ] as const) {
      const key = randomUUID();
      const session = await f.checkout(cookie, key, packId);
      assert.equal((await f.checkout(cookie, key, packId)).id, session.id);
      const params = f.creates.at(-1)!;
      assert.equal(params.get("line_items[0][price]"), price);
      assert.equal(params.get("line_items[0][quantity]"), "1");
      assert.equal(params.get("mode"), "payment");
      assert.equal(session.metadata?.credits, String(images));
      assert.equal(session.metadata?.pack_id, packId);
      assert.ok(params.get("custom_text[submit][message]")?.startsWith(`${images} AI images`));
      const row = await f.db.prepare("SELECT price_id,amount,credits FROM paid_orders WHERE request_id=?").bind(key).first();
      assert.deepEqual(row, { price_id: price, amount, credits: images });
      assert.equal((await f.webhook(session)).status, 200);
      assert.equal((await f.state(cookie)).account?.remaining, balance);
      session.payment_status = "paid";
      session.status = "complete";
      const results = await Promise.all([f.webhook(session), f.webhook(session, "checkout.session.async_payment_succeeded"),
        f.post("confirm", { sessionId: session.id }, cookie)]);
      results.forEach(r => assert.equal(r.status, 200));
      assert.deepEqual(await (await f.post("checkout", { requestId: key, packId }, cookie)).json(), { paid: true });
      balance += images;
      assert.equal((await f.state(cookie)).account?.remaining, balance);
    }
    assert.equal(f.creates.length, 3);
  });

  it("distinguishes an expired or failed payment from an asynchronous payment still processing", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    for (const [pack, event] of [["plus", "checkout.session.async_payment_failed"], ["pro", "checkout.session.expired"]]) {
      const session = await f.checkout(cookie, randomUUID(), pack);
      const confirm = async () => (await (await f.post("confirm", { sessionId: session.id }, cookie)).json()) as
        { paid: boolean; failed: boolean; account: PaidAccount };
      assert.equal((await confirm()).failed, false);
      assert.equal((await f.webhook(session, event)).status, 200);
      const stopped = await confirm();
      assert.equal(stopped.paid, false);
      assert.equal(stopped.failed, true);
      assert.equal(stopped.account.remaining, 0);
    }
  });

  it("rejects unknown packs and prevents an idempotency key from selecting another pack", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    for (const packId of ["", null, "unknown", ["pro"], 75, "__proto__"]) {
      assert.equal((await f.post("checkout", { requestId: randomUUID(), packId }, cookie)).status, 400);
    }
    const key = randomUUID();
    const session = await f.checkout(cookie, key, "plus");
    assert.equal((await f.post("checkout", { requestId: key, packId: "pro" }, cookie)).status, 409);
    session.payment_status = "paid";
    assert.equal((await f.webhook(session)).status, 200);
    assert.equal((await f.post("checkout", { requestId: key }, cookie)).status, 409);
    assert.equal(f.creates.length, 1);
    assert.equal((await f.state(cookie)).account?.remaining, 30);
  });

  it("fails closed on missing, ambiguous, or mismatched Stripe catalog entries", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    const price = f.prices[2];
    const checkout = () => f.post("checkout", { requestId: randomUUID(), packId: "pro" }, cookie);
    for (const change of [
      { lookup_key: "missing" }, { active: false }, { livemode: false }, { currency: "eur" }, { type: "recurring" },
      { unit_amount: 990 }, { metadata: { app: "other", images: "75" } }, { metadata: { app: "guitarcanvas", images: "30" } },
    ]) {
      f.prices[2] = { ...price, ...change };
      assert.equal((await checkout()).status, 503);
    }
    f.prices[2] = price;
    f.prices.push({ ...price, id: "price_duplicate" });
    assert.equal((await checkout()).status, 503);
    assert.equal(f.creates.length, 0);
    assert.equal(await f.db.prepare("SELECT COUNT(*) AS n FROM paid_orders").first("n"), 0);
  });

  it("checks the paid session against the saved order even after a catalog change", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    const session = await f.checkout(cookie, randomUUID(), "pro");
    session.payment_status = "paid";
    session.metadata!.credits = "30";
    assert.equal((await f.webhook(session)).status, 400);
    session.metadata!.credits = "75";
    session.metadata!.pack_id = "plus";
    assert.equal((await f.webhook(session)).status, 400);
    session.metadata!.pack_id = "pro";
    session.line_items!.data[0].price!.id = "price_plus";
    assert.equal((await f.webhook(session)).status, 400);
    session.line_items!.data[0].price!.id = "price_pro";
    session.amount_total = 2990;
    assert.equal((await f.webhook(session)).status, 400);
    assert.equal((await f.state(cookie)).account?.remaining, 0);
    session.amount_total = 4990;
    f.prices[2].active = false;
    assert.equal((await f.webhook(session)).status, 200);
    assert.equal((await f.state(cookie)).account?.remaining, 75);
  });

  it("keeps usage and proportional refund holds isolated across mixed packs", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    const plus = await f.paid(cookie, "plus");
    const made = await (await f.post("generate", input(), cookie)).json() as { design: PaidDesign };
    const pro = await f.paid(cookie, "pro");
    await f.paid(cookie, "starter");
    assert.equal((await f.state(cookie)).account?.remaining, 110);
    const plusId = plus.payment_intent as string;
    const proId = pro.payment_intent as string;
    f.refunds.set(plusId, [{ amount: 1495, status: "succeeded" }]);
    await f.webhook({ payment_intent: plusId }, "refund.updated");
    assert.equal((await f.state(cookie)).account?.remaining, 95); // 15 - 1 spent + 75 + 6
    f.refunds.set(proId, [{ amount: 2495, status: "pending" }]);
    await f.webhook({ payment_intent: proId }, "refund.created");
    assert.equal((await f.state(cookie)).account?.remaining, 57); // 37.5 rounds down to 37
    f.refunds.set(proId, [{ amount: 2495, status: "failed" }]);
    await f.webhook({ payment_intent: proId }, "refund.failed");
    assert.equal((await f.state(cookie)).account?.remaining, 95);
    f.refunds.set(plusId, [{ amount: 1495, status: "succeeded" }, { amount: 1495, status: "succeeded" }]);
    await f.webhook({ payment_intent: plusId }, "charge.refunded");
    await f.webhook(plus);
    assert.equal((await f.state(cookie)).account?.remaining, 81);
    assert.equal((await f.get(`artwork/${made.design.id}`, cookie)).status, 200);
    f.refunds.set(proId, [{ amount: 4990, status: "succeeded" }]);
    assert.equal((await f.post("generate", input(), cookie)).status, 200); // Missing webhook, spend from Starter instead.
    assert.equal((await f.state(cookie)).account?.remaining, 5);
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
    release();
    const interrupted = await pending;
    assert.equal(interrupted.status, 409);
    const details = await interrupted.json() as { error: string; message: string };
    assert.equal(details.error, "INTERRUPTED");
    assert.match(details.message, /no images were deducted/i);
    assert.doesNotMatch(details.message, /credits?/i);
    assert.equal((await f.bucket.list()).objects.length, 0);
    assert.equal((await f.state(cookie)).account?.remaining, 6);
  });

  it("keeps unused credits available years after purchase across all three packs", async t => {
    const f = await fixture(t);
    const cookie = await f.guest();
    for (const pack of ["starter", "plus", "pro"]) await f.paid(cookie, pack);
    const old = Date.now() - 10 * 365 * 86_400_000;
    await f.db.prepare("UPDATE paid_orders SET created_at=?,paid_at=?").bind(old, old).run();
    assert.equal((await f.state(cookie)).account?.remaining, 111);
    assert.equal((await f.post("generate", input(), cookie)).status, 200);
    assert.equal((await f.state(cookie)).account?.remaining, 110);
  });

  it("allows paid generation and refinement past the old site-wide daily limit", async t => {
    const f = await fixture(t, { AI_DAILY_IMAGE_LIMIT: "100" });
    const day = new Date().toISOString().slice(0, 10);
    await f.db.prepare("INSERT INTO paid_daily_attempts(day,attempts) VALUES(?,101)").bind(day).run();
    const cookie = await f.guest();
    await f.paid(cookie, "pro");
    const first = await f.post("generate", input(), cookie);
    assert.equal(first.status, 200);
    const { design } = await first.json() as { design: PaidDesign };
    assert.equal((await f.post("generate", { ...input(), sourceId: design.id }, cookie)).status, 200);
    assert.equal((await f.state(cookie)).account?.remaining, 73);
    const other = await f.guest();
    assert.equal((await f.post("generate", input(), other)).status, 402);
    await f.paid(other, "plus");
    assert.equal((await f.post("generate", input(), other)).status, 200);
    assert.equal((await f.state(other)).account?.remaining, 29);
    assert.equal(f.provider.count, 3);
    assert.equal(await f.db.prepare("SELECT SUM(attempts) FROM paid_daily_attempts").first("SUM(attempts)"), 101);
  });

  it("keeps sales and generation available without a configured daily budget", async t => {
    const f = await fixture(t);
    assert.equal((await f.state("")).enabled, true);
    const cookie = await f.guest();
    await f.paid(cookie);
    assert.equal((await f.post("generate", input(), cookie)).status, 200);
    assert.equal((await f.state(cookie)).account?.remaining, 5);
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
