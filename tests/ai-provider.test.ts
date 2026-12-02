import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateArtwork, ProviderError } from "../lib/ai/provider";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW0kAAAAASUVORK5CYII=";
const options = { apiKey: "private-test-key", baseUrl: "https://api.tu-zi.com/v1", prompt: "Botanical artwork in green and cream" };
const inline = (data = png, mimeType = "image/png") => ({ inlineData: { mimeType, data } });
const payload = (parts: unknown[] = [inline()]) => ({ candidates: [{ finishReason: "STOP", content: { parts } }] });
const json = (body: unknown, headers: HeadersInit = {}) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", ...headers } });
const stub = (handler: (url: string, init?: RequestInit) => Response | Promise<Response>): typeof fetch =>
  async (input, init) => handler(String(input), init);
const isError = (code: string) => (error: unknown) => {
  assert.ok(error instanceof ProviderError);
  assert.equal(error.code, code);
  assert.equal(error.message, code);
  return true;
};

describe("AI artwork provider", () => {
  it("generates artwork from text with the shared native Gemini model and 4K configuration", async () => {
    let calls = 0;
    const result = await generateArtwork(options, stub((url, init) => {
      calls++;
      assert.equal(url, "https://api.tu-zi.com/v1beta/models/nano-banana-2:generateContent");
      assert.equal(init?.method, "POST");
      assert.equal(init?.redirect, "manual");
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer private-test-key");
      const body = JSON.parse(String(init?.body));
      assert.deepEqual(body.contents, [{ role: "user", parts: [{ text: options.prompt }] }]);
      assert.deepEqual(body.generationConfig, { responseModalities: ["TEXT", "IMAGE"], imageConfig: { imageSize: "4K" } });
      return json(payload());
    }));
    assert.equal(calls, 1);
    assert.equal(result.mimeType, "image/png");
    assert.deepEqual(result.bytes, new Uint8Array(Buffer.from(png, "base64")));
  });

  it("adds the selected artwork as inlineData for a revision", async () => {
    await generateArtwork({ ...options, reference: { mimeType: "image/png", data: png } }, stub((_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      assert.deepEqual(parts[1], inline());
      return json(payload());
    }));
  });

  it("accepts snake_case image parts and skips thought previews", async () => {
    const result = await generateArtwork(options, stub(() => json(payload([
      { thought: true, inlineData: { mimeType: "image/png", data: "invalid" } },
      { text: "Generated artwork" },
      { inline_data: { mime_type: "image/png", data: png } },
    ]))));
    assert.equal(result.mimeType, "image/png");
  });

  it("accepts JPEG and WebP magic with matching MIME declarations", async () => {
    for (const [mimeType, data] of [
      ["image/jpeg", btoa(String.fromCharCode(255, 216, 255, 224, 0, 0, 0))],
      ["image/webp", btoa("RIFF0000WEBP0000")],
    ]) {
      const result = await generateArtwork(options, stub(() => json(payload([inline(data, mimeType)]))));
      assert.equal(result.mimeType, mimeType);
    }
  });

  it("rejects blocked candidates even when an inline image is present", async () => {
    await assert.rejects(generateArtwork(options, stub(() => json({ candidates: [{ finishReason: "SAFETY", content: { parts: [inline()] } }] }))), isError("BLOCKED"));
  });

  it("rejects a blocked prompt without exposing the provider explanation", async () => {
    await assert.rejects(generateArtwork(options, stub(() => json({ promptFeedback: { blockReason: "SAFETY", blockReasonMessage: "private provider text" } }))), isError("BLOCKED"));
  });

  it("does not return a thought-only or text-only response as artwork", async () => {
    for (const parts of [[{ thought: true, ...inline() }], [{ text: "Unable to generate" }]]) {
      await assert.rejects(generateArtwork(options, stub(() => json(payload(parts)))), isError("INVALID_RESPONSE"));
    }
  });

  it("does not retry gateway errors and returns only a safe code", async () => {
    let calls = 0;
    await assert.rejects(generateArtwork(options, stub(() => { calls++; return new Response("secret-provider-body", { status: 503 }); })), isError("UPSTREAM_ERROR"));
    assert.equal(calls, 1);
  });

  it("sanitizes network errors", async () => {
    await assert.rejects(generateArtwork(options, stub(() => { throw new Error("secret-key-url-and-private-prompt"); })), isError("UPSTREAM_ERROR"));
  });

  it("rejects task-only responses instead of polling or repeating generation", async () => {
    let calls = 0;
    await assert.rejects(generateArtwork(options, stub(() => { calls++; return json({ request_id: "job-1" }); })), isError("INVALID_RESPONSE"));
    assert.equal(calls, 1);
  });

  it("requires server configuration and valid reference images before calling the provider", async () => {
    const noFetch = stub(() => { assert.fail("Provider must not be called"); });
    await assert.rejects(generateArtwork({ ...options, apiKey: "" }, noFetch), isError("NOT_CONFIGURED"));
    for (const baseUrl of ["http://api.tu-zi.com/v1", "https://user:pass@api.tu-zi.com/v1", "https://api.tu-zi.com/v1?key=secret", "https://api.tu-zi.com/v1/other"]) {
      await assert.rejects(generateArtwork({ ...options, baseUrl }, noFetch), isError("INVALID_CONFIGURATION"));
    }
    await assert.rejects(generateArtwork({ ...options, reference: { mimeType: "image/jpeg", data: png } }, noFetch), isError("INVALID_INPUT"));
  });

  it("rejects invalid base64, mismatched MIME types, and non-images", async () => {
    for (const part of [inline("!bad"), inline("AAAA"), inline("iVBORw0KGgp="), inline(png, "image/jpeg"), inline(png, "image/svg+xml"), inline(png + "\n")]) {
      await assert.rejects(generateArtwork(options, stub(() => json(payload([part])))), isError("INVALID_RESPONSE"));
    }
  });

  it("rejects oversized announced JSON bodies before reading", async () => {
    await assert.rejects(generateArtwork(options, stub(() => json(payload(), { "Content-Length": String(32 * 1024 * 1024 + 1) }))), isError("OUTPUT_TOO_LARGE"));
  });

  it("enforces the streamed JSON limit even without Content-Length", async () => {
    let count = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) { count++; controller.enqueue(new Uint8Array(1024 * 1024)); if (count === 34) controller.close(); },
      cancel() { cancelled = true; },
    });
    await assert.rejects(generateArtwork(options, stub(() => new Response(stream))), isError("OUTPUT_TOO_LARGE"));
    assert.ok(cancelled);
  });

  it("rejects an inline image larger than 20 MB before decoding", async () => {
    const oversized = "AAAA".repeat(Math.ceil((20 * 1024 * 1024 + 1) / 3));
    await assert.rejects(generateArtwork(options, stub(() => json(payload([inline(oversized)])))), isError("OUTPUT_TOO_LARGE"));
  });

  it("downloads approved CDN images without forwarding credentials", async () => {
    let calls = 0;
    const url = "https://apioss28.sydney-ai.com/img/result.png?signature=example";
    const result = await generateArtwork(options, stub((requestUrl, init) => {
      calls++;
      if (calls === 1) return json(payload([{ file_data: { mime_type: "image/png", file_uri: url } }]));
      assert.equal(requestUrl, url);
      assert.equal(init?.redirect, "manual");
      assert.equal(init?.credentials, "omit");
      assert.equal(new Headers(init?.headers).get("Authorization"), null);
      return new Response(new Uint8Array(Buffer.from(png, "base64")), { headers: { "Content-Type": "image/png" } });
    }));
    assert.equal(calls, 2);
    assert.equal(result.mimeType, "image/png");
  });

  it("rejects CDN hosts, paths, protocols and credentials outside the allowlist", async () => {
    for (const url of [
      "https://example.com/img/a.png", "https://apioss8.sydney-ai.com.evil.test/img/a.png",
      "http://apioss8.sydney-ai.com/img/a.png", "https://user:pass@apioss8.sydney-ai.com/img/a.png",
      "https://apioss8.sydney-ai.com:444/img/a.png", "https://apioss8.sydney-ai.com/other/a.png",
      "https://apioss8.sydney-ai.com/img/a.png#fragment", "https://127.0.0.1/img/a.png",
    ]) {
      let calls = 0;
      await assert.rejects(generateArtwork(options, stub(() => { calls++; return json(payload([{ fileData: { mimeType: "image/png", fileUri: url } }])); })), isError("INVALID_RESPONSE"));
      assert.equal(calls, 1);
    }
  });

  it("rejects redirects from the gateway and the CDN", async () => {
    await assert.rejects(generateArtwork(options, stub(() => new Response(null, { status: 302, headers: { Location: "https://example.com" } }))), isError("UPSTREAM_ERROR"));
    let calls = 0;
    await assert.rejects(generateArtwork(options, stub(() => ++calls === 1
      ? json(payload([{ fileData: { mimeType: "image/png", fileUri: "https://apioss8.sydney-ai.com/ximg/a.png" } }]))
      : new Response(null, { status: 302, headers: { Location: "https://example.com" } }))), isError("INVALID_RESPONSE"));
    assert.equal(calls, 2);
  });

  it("checks CDN image size and magic bytes", async () => {
    for (const response of [
      new Response("not-a-png", { headers: { "Content-Type": "image/png" } }),
      new Response("", { headers: { "Content-Type": "image/png", "Content-Length": String(20 * 1024 * 1024 + 1) } }),
    ]) {
      let calls = 0;
      const expected = response.headers.has("Content-Length") ? "OUTPUT_TOO_LARGE" : "INVALID_RESPONSE";
      await assert.rejects(generateArtwork(options, stub(() => ++calls === 1
        ? json(payload([{ fileData: { mimeType: "image/png", fileUri: "https://apioss8.sydney-ai.com/img/a.png" } }])) : response)), isError(expected));
    }
  });

  it("times out the provider after 180 seconds even when fetch ignores abort", async (context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    let signal: AbortSignal | null | undefined;
    const request = generateArtwork(options, stub((_url, init) => { signal = init?.signal; return new Promise<Response>(() => {}); }));
    const checked = assert.rejects(request, isError("TIMEOUT"));
    context.mock.timers.tick(180_000);
    await checked;
    assert.ok(signal?.aborted);
    context.mock.timers.reset();
  });

  it("times out a stalled result stream", async (context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const request = generateArtwork(options, stub(() => new Response(new ReadableStream({ start() {} }))));
    const checked = assert.rejects(request, isError("TIMEOUT"));
    await Promise.resolve();
    context.mock.timers.tick(180_000);
    await checked;
    context.mock.timers.reset();
  });

  it("limits an approved CDN download to 30 seconds", async (context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    let calls = 0;
    let started!: () => void;
    const downloading = new Promise<void>((resolve) => { started = resolve; });
    const request = generateArtwork(options, stub(() => {
      if (++calls === 1) return json(payload([{ fileData: { mimeType: "image/png", fileUri: "https://apioss8.sydney-ai.com/img/a.png" } }]));
      started();
      return new Promise<Response>(() => {});
    }));
    const checked = assert.rejects(request, isError("TIMEOUT"));
    await downloading;
    context.mock.timers.tick(30_000);
    await checked;
    assert.equal(calls, 2);
    context.mock.timers.reset();
  });
});
