import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ArtworkResult } from "../lib/ai/provider";
import { createLocalAiHandler } from "../scripts/local-ai-access";

const origin = "http://127.0.0.1:4317";
const host = new URL(origin).host;
const launchToken = "local-launch-token-for-tests-only";
const sessionToken = "local-session-token-for-tests-only";
const ownerCookie = `gc_local_ai=${sessionToken}`;
const brief = { prompt: "A cobalt blue ocean with golden waves", style: "ocean" };
const artwork: ArtworkResult = { mimeType: "image/png", bytes: Uint8Array.of(137, 80, 78, 71) };

function route(generate: (body: unknown) => Promise<ArtworkResult> = async () => artwork) {
  return createLocalAiHandler({ origin, launchToken, sessionToken, generate });
}

function unlock(token: string, source = "null") {
  return new Request(`${origin}/api/local-ai/unlock`, {
    method: "POST",
    headers: { host, origin: source, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  });
}

function generate(headers: Record<string, string>) {
  return new Request(`${origin}/api/local-ai/generate`, {
    method: "POST",
    headers: { host, "content-type": "application/json", ...headers },
    body: JSON.stringify(brief),
  });
}

function pair(headers: Record<string, string> = { origin }) {
  return new Request(`${origin}/api/local-ai/pair`, {
    method: "POST",
    headers: { host, "content-type": "application/json; charset=UTF-8", ...headers },
    body: "{}",
  });
}

describe("local AI owner access", () => {
  it("pairs a verified OS owner on the direct design page without generating an image", async () => {
    let generationCalls = 0;
    const handle = route(async () => { generationCalls++; return artwork; });
    let ownerChecks = 0;
    const verifyOwner = async () => { ownerChecks++; return true; };
    const paired = await handle(pair(), verifyOwner);
    assert.equal(paired.status, 200);
    assert.deepEqual(await paired.json(), { enabled: true });
    assert.match(paired.headers.get("cache-control") ?? "", /no-store/i);
    const cookieHeader = paired.headers.get("set-cookie") ?? "";
    assert.match(cookieHeader, /;\s*HttpOnly\b/i);
    assert.match(cookieHeader, /;\s*SameSite=Strict\b/i);
    assert.match(cookieHeader, /;\s*Path=\/api\/local-ai(?:;|$)/i);
    const cookie = cookieHeader.split(";")[0];
    assert.equal(cookie, ownerCookie);

    const resumed = await handle(pair({ origin, cookie }), verifyOwner);
    assert.equal(resumed.status, 200);
    assert.deepEqual(await resumed.json(), { enabled: true });
    assert.equal(ownerChecks, 1);
    assert.equal((await handle(generate({ origin }), verifyOwner)).status, 403);
    assert.equal(generationCalls, 0);
    assert.equal((await handle(generate({ origin, cookie }))).status, 200);
    assert.equal(generationCalls, 1);
  });

  it("refuses pairing without local ownership or a same-origin JSON request", async () => {
    const handle = route();
    for (const verifier of [undefined, async () => false]) {
      const denied = await handle(pair(), verifier);
      assert.equal(denied.status, 403);
      assert.equal(denied.headers.has("set-cookie"), false);
    }
    let ownerChecks = 0;
    const verifyOwner = async () => { ownerChecks++; return true; };
    const invalid: [Record<string, string>, number][] = [
      [{}, 403],
      [{ origin: "null" }, 403],
      [{ origin: "https://guitarcanvas.net" }, 403],
      [{ origin, host: "localhost:4317" }, 403],
      [{ origin, "content-type": "text/plain" }, 415],
      [{ origin, "content-type": "application/jsonp" }, 415],
    ];
    for (const [headers, status] of invalid) {
      const denied = await handle(pair(headers), verifyOwner);
      assert.equal(denied.status, status);
      assert.equal(denied.headers.has("set-cookie"), false);
    }
    assert.equal(ownerChecks, 0);
  });

  it("opens the studio from the owner's local launcher and scopes its cookie to the local API", async () => {
    const handle = route();
    const refused = await handle(unlock("invalid"));
    assert.equal(refused.status, 403);
    assert.equal(refused.headers.has("set-cookie"), false);
    assert.equal((await handle(unlock(launchToken, "https://guitarcanvas.net"))).status, 403);
    const result = await handle(unlock(launchToken));
    assert.equal(result.status, 303);
    assert.equal(new URL(result.headers.get("location")!, origin).href, `${origin}/`);
    assert.match(result.headers.get("cache-control") ?? "", /no-store/i);
    const cookie = result.headers.get("set-cookie") ?? "";
    assert.match(cookie, /^gc_local_ai=/);
    assert.match(cookie, /;\s*HttpOnly\b/i);
    assert.match(cookie, /;\s*SameSite=Strict\b/i);
    assert.match(cookie, /;\s*Path=\/api\/local-ai(?:;|$)/i);

    const status = (value?: string) => handle(new Request(`${origin}/api/local-ai/status`, {
      headers: value ? { host, cookie: value } : { host },
    }));
    assert.equal((await status()).status, 403);
    assert.equal((await status("gc_local_ai=invalid")).status, 403);
    const owner = await status(cookie.split(";")[0]);
    assert.equal(owner.status, 200);
    assert.deepEqual(await owner.json(), { enabled: true });
  });

  it("requires both the owner cookie and the exact local origin before generating", async () => {
    let calls = 0;
    const handle = route(async body => {
      calls++;
      assert.deepEqual(body, brief);
      return artwork;
    });
    for (const headers of [
      { origin },
      { origin, cookie: "gc_local_ai=invalid" },
      { cookie: ownerCookie },
      { origin: "null", cookie: ownerCookie },
      { origin: "https://guitarcanvas.net", cookie: ownerCookie },
      { host: "guitarcanvas.net", origin, cookie: ownerCookie },
    ] as Record<string, string>[]) {
      assert.equal((await handle(generate(headers))).status, 403);
    }
    assert.equal((await handle(generate({ cookie: ownerCookie, origin, "content-type": "text/plain" }))).status, 415);
    assert.equal(calls, 0);
    const result = await handle(generate({ cookie: ownerCookie, origin }));
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("content-type"), artwork.mimeType);
    assert.match(result.headers.get("cache-control") ?? "", /no-store/i);
    assert.deepEqual(new Uint8Array(await result.arrayBuffer()), artwork.bytes);
    assert.equal(calls, 1);
  });

  it("permits a new attempt after an upstream failure while preventing parallel generation", async () => {
    let reportStarted!: () => void;
    const started = new Promise<void>(resolve => { reportStarted = resolve; });
    let failFirst!: (reason: Error) => void;
    const pending = new Promise<ArtworkResult>((_, reject) => { failFirst = reject; });
    let calls = 0;
    const handle = route(async () => {
      if (++calls === 1) {
        reportStarted();
        return pending;
      }
      return artwork;
    });
    const request = () => handle(generate({ cookie: ownerCookie, origin }));
    const first = request();
    await started;
    assert.equal((await request()).status, 429);
    assert.equal(calls, 1);
    failFirst(new Error("failed upstream"));
    assert.ok((await first).status >= 500);
    assert.equal((await request()).status, 200);
    assert.equal(calls, 2);
  });
});
