import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { before, it, type TestContext } from "node:test";
import { build } from "esbuild";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { Miniflare, convertV4MiniflareOptions, Response as MFResponse } from "miniflare";

const origin = "https://guitarcanvas.net";
const clientId = "fixture.apps.googleusercontent.com";
let script: string;
let migration: string;
let pair: Awaited<ReturnType<typeof generateKeyPair>>;
before(async () => {
  pair = await generateKeyPair("RS256");
  const bundle = await build({ stdin: { contents: 'import {handleAuth} from "./lib/auth/server"; import {handlePayments} from "./lib/payments/server";export default {fetch(r,e){return new URL(r.url).pathname.startsWith("/api/auth/")?handleAuth(r,e):handlePayments(r,e)}}', resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "esm", platform: "browser", target: "es2022" });
  script = bundle.outputFiles[0].text;
  migration = (await Promise.all(["0002_paid_designs", "0003_payment_refunds", "0004_google_auth", "0005_design_pack_tiers"].map(name => readFile(`migrations/${name}.sql`, "utf8")))).join("\n");
});
async function fixture(t: TestContext) {
  const pending = new Map<string, { nonce: string; challenge: string; sub: string; claims: Record<string, unknown> }>();
  let exchanges = 0;
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script, compatibilityDate: "2026-12-02", compatibilityFlags: ["nodejs_compat"], d1Databases: ["AI_DB"], r2Buckets: ["AI_IMAGES"],
    bindings: { GOOGLE_AUTH_ENABLED: "true", GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: "fixture-secret", STRIPE_EXPECT_LIVE: "true", PAYMENTS_ENABLED: "true", AI_ENABLED: "true", AI_DAILY_IMAGE_LIMIT: "100", STRIPE_SECRET_KEY: "sk_live_fixture", STRIPE_WEBHOOK_SECRET: "whsec_fixture", STRIPE_PRICE_ID: "price_fixture", STRIPE_ACCOUNT_ID: "acct_fixture", OPENAI_API_KEY: "fixture" },
    outboundService: async request => {
      const url = new URL(request.url);
      if (url.href === "https://www.googleapis.com/oauth2/v3/certs") return MFResponse.json({ keys: [{ ...await exportJWK(pair.publicKey), kid: "fixture", alg: "RS256", use: "sig" }] });
      assert.equal(url.href, "https://oauth2.googleapis.com/token");
      exchanges++;
      const body = new URLSearchParams(await request.text());
      const entry = pending.get(body.get("code")!); assert.ok(entry);
      assert.equal(body.get("client_id"), clientId); assert.equal(body.get("client_secret"), "fixture-secret");
      assert.equal(body.get("redirect_uri"), origin + "/api/auth/google/callback");
      assert.equal(createHash("sha256").update(body.get("code_verifier")!).digest("base64url"), entry.challenge);
      const token = await new SignJWT({ nonce: entry.nonce, email: `${entry.sub}@example.test`, email_verified: true, ...entry.claims }).setSubject(entry.sub).setAudience(String(entry.claims.aud ?? clientId)).setIssuer(String(entry.claims.iss ?? "https://accounts.google.com")).setIssuedAt().setExpirationTime("5m").setProtectedHeader({ alg: "RS256", kid: "fixture" }).sign(pair.privateKey);
      return MFResponse.json({ id_token: token });
    },
  }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("AI_DB");
  await db.batch(migration.split(";").map(s => s.trim()).filter(Boolean).map(s => db.prepare(s)));
  const post = (path: string, cookie = "", body = {}) => mf.dispatchFetch(origin + path, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(body) });
  const get = (path: string, cookie = "") => mf.dispatchFetch(origin + path, { headers: { Cookie: cookie }, redirect: "manual" });
  async function start(sub = "alice", claims: Record<string, unknown> = {}, returnPath?: string) {
    const response = await post("/api/payments/login", "", { returnPath }); assert.equal(response.status, 200);
    const { url: href } = await response.json() as { url: string }; const url = new URL(href);
    assert.equal(url.origin, "https://accounts.google.com"); assert.equal(url.searchParams.get("scope"), "openid email");
    const code = randomUUID(); pending.set(code, { nonce: url.searchParams.get("nonce")!, challenge: url.searchParams.get("code_challenge")!, sub, claims });
    return { path: `/api/auth/google/callback?state=${url.searchParams.get("state")}&code=${code}`, cookie: response.headers.get("Set-Cookie")!.split(";")[0] };
  }
  async function login(sub = "alice") {
    const flow = await start(sub); const response = await get(flow.path, flow.cookie);
    assert.equal(response.headers.get("Location"), origin + "/?signin=success");
    const cookie = response.headers.getSetCookie().find(v => v.startsWith("gc_account="))!;
    assert.ok(cookie); assert.match(cookie, /HttpOnly; SameSite=Lax/); assert.match(cookie, /Secure/);
    return cookie.split(";")[0];
  }
  return { mf, db, post, get, start, login, exchanges: () => exchanges };
}

it("requires Google login for purchases, generation, and artwork; anonymous cookies cannot bypass it", async t => {
  const f = await fixture(t);
  const token = randomBytes(32).toString("hex");
  await f.db.prepare("INSERT INTO paid_guests(id,token_hash,created_at) VALUES(?,?,?)").bind(randomUUID(), createHash("sha256").update(`live:${token}`).digest("hex"), Date.now()).run();
  const cookie = `gc_paid_guest=${token}`;
  for (const path of ["guest", "checkout", "generate", "confirm"]) assert.equal((await f.post(`/api/payments/${path}`, cookie)).status, 401);
  assert.equal((await f.get(`/api/payments/artwork/${randomUUID()}`, cookie)).status, 401);
  const status = await (await f.get("/api/payments/status", cookie)).json() as { account: unknown; authRequired: boolean };
  assert.equal(status.authRequired, true); assert.equal(status.account, null);
});

it("binds a verified Google subject to a persistent account across browsers without migrating guest designs", async t => {
  const f = await fixture(t);
  const first = await f.login(); const second = await f.login(); const other = await f.login("bob");
  assert.notEqual(first, second);
  const users = await f.db.prepare("SELECT * FROM auth_users").all<{guest_id: string; google_sub: string}>(); assert.equal(users.results.length, 2);
  const owner = users.results.find(u => u.google_sub === "alice")!;
  await f.db.prepare("INSERT INTO paid_orders(id,guest_id,request_id,price_id,amount,currency,credits,livemode,status,created_at) VALUES(?,?,?,'price_fixture',990,'usd',6,1,'paid',?)").bind(randomUUID(), owner.guest_id, randomUUID(), Date.now()).run();
  const getState = async (cookie: string) => await (await f.get("/api/payments/status", cookie)).json() as { user: {email:string}; account: {remaining:number} };
  for (const cookie of [first, second]) { const state = await getState(cookie); assert.equal(state.user.email, "alice@example.test"); assert.equal(state.account.remaining, 6); }
  assert.equal((await getState(other)).account.remaining, 0);
  assert.equal((await f.post("/api/auth/logout", first)).status, 200);
  assert.equal((await f.post("/api/payments/guest", first)).status, 401);
  assert.equal((await f.post("/api/payments/guest", second)).status, 200);
});

it("rejects callback CSRF, state replay, and expired sessions", async t => {
  const f = await fixture(t); const flow = await f.start();
  assert.match((await f.get(flow.path)).headers.get("Location")!, /signin=failed/); assert.equal(f.exchanges(), 0);
  assert.match((await f.get(flow.path, flow.cookie)).headers.get("Location")!, /signin=success/);
  assert.match((await f.get(flow.path, flow.cookie)).headers.get("Location")!, /signin=failed/); assert.equal(f.exchanges(), 1);
  const cookie = await f.login(); await f.db.prepare("UPDATE auth_sessions SET expires_at=0").run();
  assert.equal((await f.post("/api/payments/guest", cookie)).status, 401);
});

it("returns to the same studio category after Google sign-in or cancellation", async t => {
  const f = await fixture(t);
  const tele = await f.start("alice", {}, "/telecaster-pickguard-designer/");
  assert.equal((await f.get(tele.path, tele.cookie)).headers.get("Location"), origin + "/telecaster-pickguard-designer/?signin=success");
  const strat = await f.start("alice", {}, "/strat-pickguard-designer");
  const cancelled = strat.path.replace(/&code=.*/, "&error=access_denied");
  assert.equal((await f.get(cancelled, strat.cookie)).headers.get("Location"), "/strat-pickguard-designer/?signin=failed");
  const unknown = await f.start("alice", {}, "//outside.example/");
  assert.equal((await f.get(unknown.path, unknown.cookie)).headers.get("Location"), origin + "/?signin=success");
});

it("returns only the current account email to the header and clears it after logout", async t => {
  const f = await fixture(t);
  const anonymous = await f.get("/api/auth/status");
  assert.deepEqual(await anonymous.json(), {enabled:true,user:null});
  assert.match(anonymous.headers.get("Cache-Control")!, /no-store/);
  const cookie = await f.login();
  assert.deepEqual(await (await f.get("/api/auth/status",cookie)).json(), {enabled:true,user:{email:"alice@example.test"}});
  await f.post("/api/auth/logout",cookie);
  assert.deepEqual(await (await f.get("/api/auth/status",cookie)).json(), {enabled:true,user:null});
});

it("rejects unverified email, mismatched nonce, wrong audience and issuer", async t => {
  const f = await fixture(t);
  for (const claims of [{email_verified:false}, {nonce:"wrong"}, {aud:"other-app"}, {iss:"https://attacker.test"}]) {
    const flow = await f.start("alice", claims);
    const result = await f.get(flow.path, flow.cookie); assert.match(result.headers.get("Location")!, /signin=failed/);
    assert.ok(!result.headers.getSetCookie().some(v => v.startsWith("gc_account=")));
  }
  assert.equal((await f.db.prepare("SELECT count(*) AS n FROM auth_users").first<{n:number}>())?.n, 0);
});

it("rejects cross-origin login/logout and unapproved OAuth callback origins", async t => {
  const f = await fixture(t);
  assert.equal((await f.mf.dispatchFetch(origin+"/api/payments/login", {method:"POST",headers:{Origin:"https://attacker.test","Content-Type":"application/json"},body:"{}"})).status, 403);
  const cookie = await f.login();
  await f.mf.dispatchFetch(origin+"/api/auth/logout", {method:"POST",headers:{Origin:"https://attacker.test","Content-Type":"application/json",Cookie:cookie},body:"{}",redirect:"manual"});
  assert.equal((await f.post("/api/payments/guest",cookie)).status,200);
  assert.equal((await f.mf.dispatchFetch("https://unapproved.pages.dev/api/payments/login", {method:"POST",headers:{Origin:"https://unapproved.pages.dev","Content-Type":"application/json"},body:"{}"})).status,400);
});
