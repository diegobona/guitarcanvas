import assert from "node:assert/strict";
import { it } from "node:test";
import { HttpError } from "../lib/ai/server";
import { generateLocalArtwork } from "../scripts/local-ai-generation";

const brief = { prompt: "Forest green leaves and gold vines", style: "botanical" };
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW0kAAAAASUVORK5CYII=";

it("sends exactly one local concept with its style and optional reference to the shared image adapter", async () => {
  let calls = 0;
  const result = await generateLocalArtwork({ ...brief, referenceDataUrl: `data:image/png;base64,${png}` }, "local-test-key", async (url, init) => {
    calls++;
    assert.equal(String(url), "https://api.tu-zi.com/v1beta/models/nano-banana-2:generateContent");
    const payload = JSON.parse(String(init?.body));
    const parts = payload.contents[0].parts;
    assert.match(parts[0].text, /Style direction: Botanical/);
    assert.ok(parts[0].text.includes(brief.prompt));
    assert.deepEqual(parts[1].inlineData, { mimeType: "image/png", data: png });
    return Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: png } }] } }] });
  });
  assert.equal(calls, 1);
  assert.equal(result.mimeType, "image/png");
  assert.deepEqual(result.bytes, new Uint8Array(Buffer.from(png, "base64")));
});

it("rejects invalid local inputs before contacting the provider", async () => {
  for (const body of [
    null, [], { ...brief, prompt: "short" }, { ...brief, prompt: "a".repeat(1201) },
    { ...brief, style: "unknown" }, { ...brief, referenceDataUrl: "data:image/jpeg;base64," + png },
  ]) {
    let calls = 0;
    await assert.rejects(generateLocalArtwork(body, "local-test-key", async () => {
      calls++;
      return new Response();
    }), (error: unknown) => error instanceof HttpError && error.status === 400);
    assert.equal(calls, 0);
  }
});

it("returns a safe error without retrying a failed local generation", async () => {
  let calls = 0;
  await assert.rejects(generateLocalArtwork(brief, "local-test-key", async () => {
    calls++;
    return new Response("private upstream response", { status: 503 });
  }), (error: unknown) => error instanceof HttpError && error.status === 502
    && !error.message.includes("private upstream response") && !error.message.includes("local-test-key"));
  assert.equal(calls, 1);
});
