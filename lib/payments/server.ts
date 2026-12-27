import Stripe from "stripe";
import { authRequired, beginGoogleLogin, readIdentity } from "../auth/server";
import { HttpError, assertSameOrigin, json, parseReference, readJson, type AiEnv } from "../ai/server";
import { designStyles, type DesignStyle } from "../ai/contracts";
import { designPacks, type DesignPack } from "../ai/offer";
import { generateArtwork } from "../ai/provider";
import { buildArtworkPrompt } from "../ai/prompts";
import { studioReturnPath } from "../seo/pages";
import type { PaidAccount, PaidDesign, PaymentStatus } from "./contracts";

export type PaymentEnv = Omit<AiEnv, "AI_ENABLED" | "AI_DAILY_IMAGE_LIMIT"> & {
  AI_ENABLED?: string; AI_DAILY_IMAGE_LIMIT?: string;
  PAYMENTS_ENABLED?: string; STRIPE_SECRET_KEY?: string; STRIPE_PRICE_ID?: string;
  STRIPE_WEBHOOK_SECRET?: string; STRIPE_EXPECT_LIVE?: string; STRIPE_ACCOUNT_ID?: string;
  LOCAL_PAYMENT_POLLING?: string;
  GOOGLE_AUTH_ENABLED?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string;
};
type Guest = { id: string; token_hash: string; created_at: number };
type Order = { id: string; guest_id: string; request_id: string; checkout_id: string | null; checkout_url: string | null; price_id: string; amount: number; currency: string; credits: number; livemode: number; status: string; created_at: number };
type Generation = { id: string; guest_id: string; request_id: string; request_hash: string; prompt: string; style: DesignStyle; source_id: string | null; status: PaidDesign["status"]; image_key: string | null; error: string | null; created_at: number; updated_at: number };
const COOKIE = "gc_paid_guest";
const STALE_MS = 5 * 60_000;
const encoder = new TextEncoder();
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const paymentScope = (env: PaymentEnv) => env.LOCAL_PAYMENT_POLLING === "true" ? "local" : "production";

function stripe(env: PaymentEnv) {
  if (!env.STRIPE_SECRET_KEY || !/^[sr]k_(test|live)_/.test(env.STRIPE_SECRET_KEY)) throw new HttpError(503, "PAYMENTS_UNAVAILABLE", "Payments are not available yet.");
  const liveKey = /^[sr]k_live_/.test(env.STRIPE_SECRET_KEY);
  if (liveKey !== (env.STRIPE_EXPECT_LIVE === "true")) throw new HttpError(503, "PAYMENT_MODE", "Payment configuration needs attention.");
  return new Stripe(env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 1, timeout: 25_000 });
}

async function hash(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))), b => b.toString(16).padStart(2, "0")).join("");
}
function tokenFrom(request: Request) {
  return request.headers.get("Cookie")?.split(";").map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
}
function cookie(request: Request, token: string) {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/api/payments; Max-Age=31536000${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}
async function guest(request: Request, env: PaymentEnv) {
  if (authRequired(env)) {
    const identity = await readIdentity(request, env);
    return identity ? env.AI_DB.prepare("SELECT * FROM paid_guests WHERE id=?").bind(identity.guest_id).first<Guest>() : null;
  }
  const token = tokenFrom(request);
  if (!env.AI_DB || !token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return env.AI_DB.prepare("SELECT * FROM paid_guests WHERE token_hash=?").bind(await hash(`${env.STRIPE_EXPECT_LIVE === "true" ? "live" : "test"}:${token}`)).first<Guest>();
}
async function requireGuest(request: Request, env: PaymentEnv) {
  const owner = await guest(request, env);
  if (!owner) throw new HttpError(401, "AUTH_REQUIRED", "Sign in with Google to access your design pack.");
  return owner;
}
function enabled(env: PaymentEnv, request: Request) {
  const localPolling = env.LOCAL_PAYMENT_POLLING === "true" && new URL(request.url).hostname === "127.0.0.1";
  return env.PAYMENTS_ENABLED === "true" && env.AI_ENABLED === "true" && Number(env.AI_DAILY_IMAGE_LIMIT) > 0
    && /^[sr]k_(live|test)_/.test(env.STRIPE_SECRET_KEY ?? "") && /^[sr]k_live_/.test(env.STRIPE_SECRET_KEY ?? "") === (env.STRIPE_EXPECT_LIVE === "true")
    && Boolean(env.AI_DB && env.AI_IMAGES && env.OPENAI_API_KEY && env.STRIPE_PRICE_ID && (env.STRIPE_WEBHOOK_SECRET || localPolling) && env.STRIPE_ACCOUNT_ID);
}
function publicDesign(row: Generation): PaidDesign {
  return { id: row.id, prompt: row.prompt, style: row.style, status: row.status, createdAt: row.created_at,
    ...(row.source_id ? { sourceId: row.source_id } : {}), ...(row.error ? { error: row.error } : {}),
    ...(row.status === "complete" ? { imageUrl: `/api/payments/artwork/${row.id}`, previewUrl: `/api/payments/artwork/${row.id}?preview=1` } : {}) };
}
async function releaseStale(owner: Guest, env: PaymentEnv) {
  await env.AI_DB.prepare("UPDATE paid_generations SET status='failed', error=?, updated_at=? WHERE guest_id=? AND status='pending' AND updated_at<?")
    .bind("This request was interrupted. No generation was charged. Try again.", Date.now(), owner.id, Date.now() - STALE_MS).run();
}
// SQLite integer arithmetic rounds remaining entitlements down for partial refunds.
const allowance = "CAST(o.credits * (o.amount-o.refund_amount) / o.amount AS INTEGER)";
async function account(owner: Guest, env: PaymentEnv): Promise<PaidAccount> {
  await releaseStale(owner, env);
  const totals = await env.AI_DB.prepare(`SELECT COALESCE(SUM(${allowance}),0) AS total,
    COALESCE(SUM(MAX(0,${allowance}-(SELECT COUNT(*) FROM paid_generations g WHERE g.order_id=o.id AND g.status IN ('complete','pending')))),0) AS remaining,
    COALESCE(MAX(o.refund_amount>0),0) AS refunded
    FROM paid_orders o WHERE o.guest_id=? AND o.status='paid'`)
    .bind(owner.id).first<{ total: number; remaining: number; refunded: number }>();
  const pending = await env.AI_DB.prepare("SELECT COUNT(*) AS count FROM paid_generations WHERE guest_id=? AND status='pending'").bind(owner.id).first<{count: number}>();
  const rows = await env.AI_DB.prepare("SELECT * FROM paid_generations WHERE guest_id=? ORDER BY created_at DESC, id DESC LIMIT 100").bind(owner.id).all<Generation>();
  return { total: totals?.total ?? 0, reserved: pending?.count ?? 0, remaining: totals?.remaining ?? 0, refunded: Boolean(totals?.refunded), designs: rows.results.map(publicDesign) };
}
async function status(request: Request, env: PaymentEnv) {
  const owner = await guest(request, env);
  const identity = await readIdentity(request, env);
  const result: PaymentStatus = { enabled: enabled(env, request), livemode: env.STRIPE_EXPECT_LIVE === "true", authRequired: authRequired(env), user: identity ? { email: identity.email } : null, account: owner ? await account(owner, env) : null };
  return json(result, 200, owner && !authRequired(env) ? { "Set-Cookie": cookie(request, tokenFrom(request)!) } : undefined);
}
async function createGuest(request: Request, env: PaymentEnv) {
  if (authRequired(env)) { await requireGuest(request, env); return status(request, env); }
  if (!enabled(env, request)) throw new HttpError(503, "SALES_CLOSED", "Checkout is temporarily unavailable. Please try again shortly.");
  const existing = await guest(request, env);
  if (existing) return status(request, env);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
  await env.AI_DB.prepare("INSERT INTO paid_guests(id,token_hash,created_at) VALUES(?,?,?)").bind(crypto.randomUUID(), await hash(`${env.STRIPE_EXPECT_LIVE === "true" ? "live" : "test"}:${token}`), Date.now()).run();
  return json({ ok: true }, 201, { "Set-Cookie": cookie(request, token) });
}
function requestId(input: Record<string, unknown>) {
  if (typeof input.requestId !== "string" || !idPattern.test(input.requestId)) throw new HttpError(400, "REQUEST_ID", "Please retry from the designer.");
  return input.requestId;
}
async function checkoutPrice(client: Stripe, env: PaymentEnv, pack: DesignPack) {
  const mismatch = new HttpError(503, "PRICE", "Checkout pricing needs attention.");
  let price: Stripe.Price;
  if (pack.id === "starter") {
    // Keep the original configured price for existing installations and old clients.
    price = await client.prices.retrieve(env.STRIPE_PRICE_ID!);
    if (price.id !== env.STRIPE_PRICE_ID) throw mismatch;
  } else {
    const result = await client.prices.list({ lookup_keys: [pack.lookupKey], limit: 2 });
    if (result.has_more || result.data.length !== 1) throw mismatch;
    price = result.data[0];
    if (price.lookup_key !== pack.lookupKey || price.metadata?.app !== "guitarcanvas"
      || price.metadata.images !== String(pack.images)) throw mismatch;
  }
  if (!price.active || price.type !== "one_time" || price.currency !== pack.currency.toLowerCase()
    || price.unit_amount !== pack.amountCents || price.livemode !== (env.STRIPE_EXPECT_LIVE === "true")) throw mismatch;
  return price;
}
async function checkout(request: Request, env: PaymentEnv) {
  if (!enabled(env, request)) throw new HttpError(503, "SALES_CLOSED", "Checkout is temporarily unavailable. Please try again shortly.");
  const owner = await requireGuest(request, env);
  const input = await readJson(request);
  const key = requestId(input);
  const packId = input.packId === undefined ? "starter" : input.packId;
  const pack = designPacks.find(p => p.id === packId);
  if (!pack) throw new HttpError(400, "PACK", "Choose a valid image pack.");
  const client = stripe(env);
  const merchant = await client.accounts.retrieve(null);
  if (merchant.id !== env.STRIPE_ACCOUNT_ID || !merchant.charges_enabled) throw new HttpError(503, "MERCHANT", "Checkout is temporarily unavailable.");
  const price = await checkoutPrice(client, env, pack);
  const now = Date.now();
  const id = crypto.randomUUID();
  await env.AI_DB.prepare("INSERT INTO paid_orders(id,guest_id,request_id,price_id,amount,currency,credits,livemode,status,created_at) VALUES(?,?,?,?,?,'usd',?,?,'creating',?) ON CONFLICT(guest_id,request_id) DO NOTHING")
    .bind(id, owner.id, key, price.id, pack.amountCents, pack.images, Number(price.livemode), now).run();
  const order = await env.AI_DB.prepare("SELECT * FROM paid_orders WHERE guest_id=? AND request_id=?").bind(owner.id, key).first<Order>();
  if (!order) throw new HttpError(503, "ORDER", "Could not prepare your order.");
  if (order.price_id !== price.id || order.credits !== pack.images || order.amount !== pack.amountCents
    || order.currency !== price.currency || Boolean(order.livemode) !== price.livemode) {
    throw new HttpError(409, "REQUEST_CONFLICT", "This checkout was started for a different pack. Please try again.");
  }
  if (order.status === "paid") return json({ paid: true });
  if (["expired", "failed"].includes(order.status)) throw new HttpError(409, "CHECKOUT_EXPIRED", "This checkout expired. Start a new purchase.");
  if (order.checkout_url) return json({ url: order.checkout_url });
  const returnUrl = new URL(request.url).origin + studioReturnPath(input.returnPath);
  const session = await client.checkout.sessions.create({
    mode: "payment", line_items: [{ price: order.price_id, quantity: 1 }], client_reference_id: order.id,
    metadata: { order_id: order.id, app: "guitarcanvas", scope: paymentScope(env), pack_id: pack.id, credits: String(order.credits) },
    success_url: `${returnUrl}?checkout=success&session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${returnUrl}?checkout=cancelled`,
    adaptive_pricing: { enabled: false },
    integration_identifier: "guitarcanvas-hosted-cmqzbwte",
    custom_text: { submit: { message: `${order.credits} AI images, generated one at a time. Digital files only. Your purchase is saved to your GuitarCanvas account.` } },
  }, { idempotencyKey: `guitarcanvas-checkout-${order.id}` });
  if (!session.url) throw new HttpError(503, "CHECKOUT", "Could not open checkout.");
  await env.AI_DB.prepare("UPDATE paid_orders SET checkout_id=?, checkout_url=?, status=CASE WHEN status='creating' THEN 'pending' ELSE status END WHERE id=? AND (checkout_id IS NULL OR checkout_id=?)")
    .bind(session.id, session.url, order.id, session.id).run();
  return json({ url: session.url });
}

async function syncRefunds(order: Order, session: Stripe.Checkout.Session, env: PaymentEnv) {
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!paymentIntent) throw new HttpError(503, "PAYMENT_RECHECK", "Could not verify your purchase. Please try again.");
  const checkedAt = Date.now();
  let refunded = 0;
  for await (const refund of stripe(env).refunds.list({ payment_intent: paymentIntent, limit: 100 })) {
    if (refund.status === "succeeded" || refund.status === "pending" || refund.status === "requires_action") refunded += refund.amount;
  }
  refunded = Math.min(order.amount, refunded);
  await env.AI_DB.batch([
    env.AI_DB.prepare("UPDATE paid_orders SET payment_intent_id=?,refund_amount=?,refund_checked_at=? WHERE id=? AND refund_checked_at<=?").bind(paymentIntent, refunded, checkedAt, order.id, checkedAt),
    env.AI_DB.prepare(`UPDATE paid_generations SET status='failed',error=?,updated_at=? WHERE order_id=? AND status='pending' AND
      (SELECT ${allowance} FROM paid_orders o WHERE o.id=?) <= (SELECT COUNT(*) FROM paid_generations WHERE order_id=? AND status='complete')`)
      .bind("This purchase was refunded. No image credit was used.", checkedAt, order.id, order.id, order.id),
  ]);
}

// Both signed webhooks and the authenticated return path use this idempotent fulfillment.
async function fulfill(sessionId: string, env: PaymentEnv, owner?: Guest) {
  const session = await stripe(env).checkout.sessions.retrieve(sessionId, { expand: ["line_items"] });
  const order = await env.AI_DB.prepare("SELECT * FROM paid_orders WHERE id=?").bind(session.metadata?.order_id ?? "").first<Order>();
  if (!order || (owner && order.guest_id !== owner.id)) throw new HttpError(404, "ORDER", "Order not found in your account.");
  const items = session.line_items?.data;
  // Sessions opened before pack selection had only the original Starter offer.
  const packId = session.metadata?.pack_id ?? "starter";
  const pack = designPacks.find(p => p.id === packId);
  if (session.mode !== "payment" || session.livemode !== Boolean(order.livemode) || session.livemode !== (env.STRIPE_EXPECT_LIVE === "true") || session.client_reference_id !== order.id
    || (order.checkout_id && order.checkout_id !== session.id) || session.metadata?.app !== "guitarcanvas" || session.metadata?.scope !== paymentScope(env)
    || pack?.images !== order.credits || session.metadata.credits !== String(order.credits)
    || session.currency !== order.currency || session.amount_total !== order.amount
    || items?.length !== 1 || session.line_items?.has_more || items[0].price?.id !== order.price_id || items[0].quantity !== 1) {
    throw new HttpError(400, "PAYMENT_MISMATCH", "Payment details do not match this order.");
  }
  if (session.payment_status !== "paid") {
    if (session.status === "expired") await env.AI_DB.prepare("UPDATE paid_orders SET status='expired' WHERE id=? AND status IN ('creating','pending')").bind(order.id).run();
    return;
  }
  await syncRefunds(order, session, env);
  await env.AI_DB.prepare("UPDATE paid_orders SET status='paid', checkout_id=?, paid_at=COALESCE(paid_at,?) WHERE id=? AND (checkout_id IS NULL OR checkout_id=?)")
    .bind(session.id, Date.now(), order.id, session.id).run();
}

async function refundEvent(object: Stripe.Refund | Stripe.Charge, env: PaymentEnv) {
  const pi = typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id;
  if (!pi) return;
  // Session lookup also handles a refund delivered before checkout fulfillment.
  for await (const session of stripe(env).checkout.sessions.list({ payment_intent: pi, limit: 100 })) {
    if (session.metadata?.app !== "guitarcanvas" || session.metadata?.scope !== paymentScope(env)) continue;
    const order = await env.AI_DB.prepare("SELECT id FROM paid_orders WHERE id=?").bind(session.metadata.order_id ?? "").first();
    if (order) await fulfill(session.id, env);
  }
}
async function confirm(request: Request, env: PaymentEnv) {
  const owner = await requireGuest(request, env);
  const input = await readJson(request);
  if (typeof input.sessionId !== "string" || !/^cs_(live|test)_[A-Za-z0-9]+$/.test(input.sessionId)) throw new HttpError(400, "CHECKOUT", "Invalid checkout reference.");
  const order = await env.AI_DB.prepare("SELECT id FROM paid_orders WHERE guest_id=? AND checkout_id=?").bind(owner.id, input.sessionId).first();
  if (!order) throw new HttpError(404, "ORDER", "Order not found in this browser.");
  await fulfill(input.sessionId, env, owner);
  const result = await env.AI_DB.prepare("SELECT status,refund_amount,amount FROM paid_orders WHERE id=?")
    .bind(order.id).first<{status: string; refund_amount: number; amount: number}>();
  if (!result) throw new HttpError(404, "ORDER", "Order not found in your account.");
  const refunded = result.refund_amount >= result.amount;
  const failed = result.status === "failed" || result.status === "expired";
  return json({ paid: result.status === "paid" && !refunded, failed, refunded, account: await account(owner, env) });
}

// Called only by the loopback development runner, never exposed as a Pages API route.
// The same canonical Stripe validation is used even when the checkout tab was closed.
export async function reconcileLocalPayments(env: PaymentEnv) {
  if (env.LOCAL_PAYMENT_POLLING !== "true") return;
  const orders = await env.AI_DB.prepare("SELECT checkout_id FROM paid_orders WHERE status='pending' AND checkout_id IS NOT NULL AND created_at>? ORDER BY created_at DESC LIMIT 10")
    .bind(Date.now() - 31 * 86_400_000).all<{ checkout_id: string }>();
  for (const order of orders.results) {
    try { await fulfill(order.checkout_id, env); }
    catch { console.error(JSON.stringify({ event: "local_payment_reconcile_failed" })); }
  }
}
async function webhook(request: Request, env: PaymentEnv) {
  if (!env.STRIPE_WEBHOOK_SECRET) throw new HttpError(503, "WEBHOOK", "Webhook is not configured.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "WEBHOOK", "Empty event.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 1024 * 1024) { await reader.cancel(); throw new HttpError(413, "WEBHOOK", "Event is too large."); }
    chunks.push(chunk.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const raw = new TextDecoder().decode(bytes);
  let event: Stripe.Event;
  try {
    event = await stripe(env).webhooks.constructEventAsync(raw, request.headers.get("Stripe-Signature") ?? "", env.STRIPE_WEBHOOK_SECRET, 300, Stripe.createSubtleCryptoProvider());
  } catch { throw new HttpError(400, "SIGNATURE", "Invalid webhook signature."); }
  if (event.livemode !== (env.STRIPE_EXPECT_LIVE === "true")) throw new HttpError(400, "PAYMENT_MODE", "Unexpected payment mode.");
  if (["charge.refunded", "refund.created", "refund.updated", "refund.failed"].includes(event.type)) {
    await refundEvent(event.data.object as Stripe.Refund | Stripe.Charge, env);
  } else if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
    const session = event.data.object as Stripe.Checkout.Session;
    // Ignore other products in the merchant account without Stripe retrieval or fulfillment.
    if (session.metadata?.app === "guitarcanvas" && session.metadata?.scope === paymentScope(env)) await fulfill(session.id, env);
  } else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object as Stripe.Checkout.Session;
    await env.AI_DB.prepare("UPDATE paid_orders SET status=? WHERE checkout_id=? AND status IN ('creating','pending')")
      .bind(event.type === "checkout.session.expired" ? "expired" : "failed", session.id).run();
  }
  return json({ received: true });
}

function base64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
async function generate(request: Request, env: PaymentEnv) {
  const owner = await requireGuest(request, env);
  if (env.AI_ENABLED !== "true" || !env.OPENAI_API_KEY || !env.AI_IMAGES) throw new HttpError(503, "AI_UNAVAILABLE", "Generation is temporarily unavailable. Your remaining images are kept.");
  const input = await readJson(request);
  const key = requestId(input);
  if (typeof input.prompt !== "string" || input.prompt.trim().length < 3 || input.prompt.trim().length > 1200) throw new HttpError(400, "PROMPT", "Describe your design using 3 to 1200 characters.");
  const prompt = input.prompt.trim();
  const style = designStyles.find(s => s.id === input.style)?.id;
  if (!style) throw new HttpError(400, "STYLE", "Choose a design style.");
  const sourceId = typeof input.sourceId === "string" ? input.sourceId : null;
  const uploaded = parseReference(input.referenceDataUrl);
  if (sourceId && !idPattern.test(sourceId)) throw new HttpError(400, "SOURCE", "Choose a saved design to refine.");
  const fingerprint = await hash(JSON.stringify([prompt, style, sourceId, input.referenceDataUrl ?? null]));
  await releaseStale(owner, env);
  const previous = await env.AI_DB.prepare("SELECT * FROM paid_generations WHERE guest_id=? AND request_id=?").bind(owner.id, key).first<Generation>();
  if (previous) {
    if (previous.request_hash !== fingerprint) throw new HttpError(409, "REQUEST_CONFLICT", "This request was already used for a different design.");
    return json({ design: publicDesign(previous), account: await account(owner, env) }, previous.status === "pending" ? 202 : 200);
  }
  // Recheck paid packs before spending, including refunds missed during webhook downtime.
  const purchases = await env.AI_DB.prepare("SELECT checkout_id FROM paid_orders WHERE guest_id=? AND status='paid' AND refund_amount<amount").bind(owner.id).all<{checkout_id: string}>();
  for (const purchase of purchases.results) await fulfill(purchase.checkout_id, env, owner);
  let reference = uploaded ? { mimeType: uploaded.mimeType, data: base64(uploaded.bytes) } : undefined;
  if (sourceId) {
    const source = await env.AI_DB.prepare("SELECT image_key FROM paid_generations WHERE id=? AND guest_id=? AND status='complete'").bind(sourceId, owner.id).first<{ image_key: string }>();
    if (!source) throw new HttpError(404, "SOURCE", "Choose one of your completed designs.");
    const image = await env.AI_IMAGES.get(source.image_key);
    if (!image) throw new HttpError(404, "SOURCE", "The source artwork is unavailable.");
    reference = { mimeType: image.httpMetadata?.contentType ?? "image/png", data: base64(new Uint8Array(await image.arrayBuffer())) };
  }
  await releaseStale(owner, env);
  const id = crypto.randomUUID();
  const now = Date.now();
  let reserved: Generation | null;
  try {
    // The quota predicate and reservation are ONE SQLite statement, including concurrent requests.
    reserved = await env.AI_DB.prepare(`INSERT INTO paid_generations(id,guest_id,request_id,request_hash,prompt,style,source_id,status,created_at,updated_at,order_id)
      SELECT ?,?,?,?,?,?,?,'pending',?,?,o.id FROM paid_orders o WHERE o.guest_id=? AND o.status='paid' AND
      ${allowance} > (SELECT COUNT(*) FROM paid_generations g WHERE g.order_id=o.id AND g.status IN ('pending','complete'))
      ORDER BY o.created_at,o.id LIMIT 1 RETURNING *`).bind(id, owner.id, key, fingerprint, prompt, style, sourceId, now, now, owner.id).first<Generation>();
  } catch { throw new HttpError(409, "BUSY", "Another image is generating. Wait for it to finish."); }
  if (!reserved) throw new HttpError(402, "NO_CREDITS", "You have no generations remaining. Purchase another design pack to continue.");
  try {
    const limit = Math.max(0, Math.min(1000, Number(env.AI_DAILY_IMAGE_LIMIT) || 0));
    const budget = await env.AI_DB.prepare(`INSERT INTO paid_daily_attempts(day,attempts) SELECT ?,1 WHERE ?>0
      ON CONFLICT(day) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts`)
      .bind(new Date(now).toISOString().slice(0, 10), limit, limit).first();
    if (!budget) throw new HttpError(429, "CAPACITY", "Generation has reached today's capacity. Your image credit has been returned.");
    const completed = await env.AI_DB.prepare("SELECT COUNT(*) AS count FROM paid_generations WHERE guest_id=? AND status='complete'").bind(owner.id).first<{ count: number }>();
    const result = await generateArtwork({ apiKey: env.OPENAI_API_KEY, baseUrl: env.OPENAI_BASE_URL,
      prompt: sourceId ? `Edit the supplied existing pickguard artwork. Preserve the recognizable design except for the requested changes. Requested changes: ${prompt}. Return flat artwork only, without a guitar, cutout shape, text labels or mockup.` : buildArtworkPrompt(prompt, style, (completed?.count ?? 0) % 3), reference });
    const imageKey = `paid/${owner.id}/${id}`;
    await env.AI_IMAGES.put(imageKey, result.bytes, { httpMetadata: { contentType: result.mimeType } });
    const saved = await env.AI_DB.prepare("UPDATE paid_generations SET status='complete',image_key=?,updated_at=? WHERE id=? AND status='pending'").bind(imageKey, Date.now(), id).run();
    if (saved.meta.changes !== 1) {
      await env.AI_IMAGES.delete(imageKey);
      throw new HttpError(409, "INTERRUPTED", "This request was interrupted. Your image credit has been returned.");
    }
    const final = await env.AI_DB.prepare("SELECT * FROM paid_generations WHERE id=?").bind(id).first<Generation>();
    return json({ design: publicDesign(final!), account: await account(owner, env) });
  } catch (error) {
    const message = error instanceof HttpError ? error.message : "This image could not be generated. No generation was charged. Try again.";
    await env.AI_DB.prepare("UPDATE paid_generations SET status='failed',error=?,updated_at=? WHERE id=? AND status='pending'").bind(message, Date.now(), id).run();
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, "GENERATION_FAILED", message);
  }
}

async function artwork(request: Request, env: PaymentEnv, id: string) {
  const owner = await requireGuest(request, env);
  if (!idPattern.test(id)) throw new HttpError(404, "ARTWORK", "Artwork not found.");
  const row = await env.AI_DB.prepare("SELECT image_key FROM paid_generations WHERE id=? AND guest_id=? AND status='complete'").bind(id, owner.id).first<{ image_key: string }>();
  if (!row) throw new HttpError(404, "ARTWORK", "Artwork not found.");
  const preview = new URL(request.url).searchParams.get("preview") === "1";
  const previewKey = `${row.image_key}/preview.jpg`;
  let object = preview ? await env.AI_IMAGES.get(previewKey) : null;
  if (!object && preview && env.AI_PREVIEW) {
    const original = await env.AI_IMAGES.get(row.image_key);
    if (original) {
      try {
        const resized = await env.AI_PREVIEW.fetch("https://preview.internal/", { method: "POST", body: original.body, headers: { "Content-Type": original.httpMetadata?.contentType ?? "image/png" }, signal: AbortSignal.timeout(20_000) });
        if (resized.ok && resized.headers.get("content-type")?.split(";")[0] === "image/jpeg") {
          const bytes = new Uint8Array(await resized.arrayBuffer());
          if (bytes.length <= 2 * 1024 * 1024 && bytes[0] === 255 && bytes[1] === 216) {
            await env.AI_IMAGES.put(previewKey, bytes, { httpMetadata: { contentType: "image/jpeg" } });
            object = await env.AI_IMAGES.get(previewKey);
          }
        } else await resized.body?.cancel();
      } catch { /* Original artwork remains available if optimization fails. */ }
    }
  }
  object ??= await env.AI_IMAGES.get(row.image_key);
  if (!object) throw new HttpError(404, "ARTWORK", "Artwork is unavailable.");
  const mime = object.httpMetadata?.contentType ?? "image/png";
  const extension = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  return new Response(object.body, { headers: { "Content-Type": mime, "Content-Disposition": `inline; filename="guitarcanvas-${id}.${extension}"`, "Cache-Control": "private, max-age=300, must-revalidate", "Vary": "Cookie", "Cross-Origin-Resource-Policy": "same-origin", "X-Content-Type-Options": "nosniff" } });
}

export async function handlePayments(request: Request, env: PaymentEnv): Promise<Response> {
  try {
    const path = new URL(request.url).pathname.replace(/\/$/, "").replace(/^\/api\/payments/, "");
    if (request.method === "GET" && path === "/status") return await status(request, env);
    if (request.method === "GET" && path.startsWith("/artwork/")) return await artwork(request, env, path.slice(9));
    if (!["/login", "/guest", "/checkout", "/confirm", "/generate", "/webhook"].includes(path)) return json({ message: "Not found." }, 404);
    if (request.method !== "POST") return json({ message: "Method not allowed." }, 405, { Allow: "POST" });
    if (path === "/webhook") return await webhook(request, env);
    assertSameOrigin(request);
    if (path === "/login") return await beginGoogleLogin(request, env);
    if (path === "/guest") return await createGuest(request, env);
    if (path === "/checkout") return await checkout(request, env);
    if (path === "/confirm") return await confirm(request, env);
    return await generate(request, env);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code, message: error.message }, error.status);
    console.error(JSON.stringify({ event: "payment_request_failed" }));
    return json({ error: "UNAVAILABLE", message: "This service is temporarily unavailable. Please try again." }, 503);
  }
}
