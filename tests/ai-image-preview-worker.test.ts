import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handlePreviewRequest, MAX_SOURCE_BYTES } from "../workers/image-preview/index";

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
const jpeg = new Uint8Array([255, 216, 255, 224]);
const webp = new Uint8Array([82, 73, 70, 70, 4, 0, 0, 0, 87, 69, 66, 80]);

function fixture(fail = false) {
  const inputs: Uint8Array[] = [];
  const transforms: ImageTransform[] = [];
  const outputs: ImageOutputOptions[] = [];
  const env = {
    IMAGES: {
      input(stream: ReadableStream<Uint8Array>): ImageTransformer {
        const input = new Response(stream).arrayBuffer().then((bytes) => inputs.push(new Uint8Array(bytes)));
        const transformer: ImageTransformer = {
          transform(options) { transforms.push(options); return transformer; },
          draw() { throw new Error("Preview must not add artwork or fetch external resources"); },
          async output(options) {
            await input;
            outputs.push(options);
            if (fail) throw new Error("provider-private-detail-and-secret");
            return {
              response: () => new Response(jpeg, { headers: { "Content-Type": "image/jpeg", "X-Provider-Internal": "private" } }),
              contentType: () => "image/jpeg",
              image: () => new Response(jpeg).body!,
            };
          },
        };
        return transformer;
      },
    },
  };
  const request = (body: BodyInit = png, type = "image/png", headers: Record<string, string> = {}) => new Request("https://preview.internal/", {
    method: "POST", headers: { "Content-Type": type, ...headers }, body,
  });
  return { env, inputs, transforms, outputs, request };
}

describe("private image preview Worker", () => {
  it("resizes raw artwork without cropping or enlarging it and returns a private JPEG", async () => {
    const f = fixture();
    const response = await handlePreviewRequest(f.request(), f.env);
    assert.equal(response.status, 200);
    assert.deepEqual(f.inputs, [png]);
    assert.deepEqual(f.transforms, [{ width: 1200, height: 1200, fit: "scale-down" }]);
    assert.deepEqual(f.outputs, [{ format: "image/jpeg", quality: 82, background: "#ffffff", anim: false }]);
    assert.equal(response.headers.get("Content-Type"), "image/jpeg");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("X-Provider-Internal"), null);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), jpeg);
  });

  it("accepts JPEG and WebP byte sources as well as PNG", async () => {
    for (const [body, type] of [[jpeg, "image/jpeg"], [webp, "image/webp"]] as const) {
      const f = fixture();
      assert.equal((await handlePreviewRequest(f.request(body, type), f.env)).status, 200);
      assert.deepEqual(f.inputs, [body]);
    }
  });

  it("rejects URLs, unsupported methods, and content-type mismatches without transforming", async () => {
    const f = fixture();
    const get = await handlePreviewRequest(new Request("https://preview.internal/?url=https://example.com/private.png"), f.env);
    assert.equal(get.status, 405);
    assert.equal(get.headers.get("Allow"), "POST");
    assert.equal((await handlePreviewRequest(f.request('{"url":"https://example.com/image.png"}', "application/json"), f.env)).status, 415);
    assert.equal((await handlePreviewRequest(f.request(png, "image/jpeg"), f.env)).status, 415);
    assert.equal((await handlePreviewRequest(f.request(new Uint8Array()), f.env)).status, 400);
    assert.equal(f.inputs.length, 0);
  });

  it("enforces the source-size limit before the image binding for declared and chunked bodies", async () => {
    const f = fixture();
    assert.equal((await handlePreviewRequest(f.request(png, "image/png", { "Content-Length": String(MAX_SOURCE_BYTES + 1) }), f.env)).status, 413);
    const tooLarge = new Uint8Array(MAX_SOURCE_BYTES + 1);
    tooLarge.set(png);
    assert.equal((await handlePreviewRequest(f.request(tooLarge), f.env)).status, 413);
    assert.equal(f.inputs.length, 0);
  });

  it("returns a fixed error without disclosing image-service details", async () => {
    const f = fixture(true);
    const response = await handlePreviewRequest(f.request(), f.env);
    assert.equal(response.status, 502);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await response.json(), { error: "PREVIEW_FAILED" });
  });
});
