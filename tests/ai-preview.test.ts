import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { getArtworkGuard, loadArtworkImage } from "../lib/ai/artwork";
import { defaultArtworkPlacement } from "../lib/ai/contracts";

const originals = { Image: globalThis.Image, document: globalThis.document, Path2D: globalThis.Path2D };
let imageDecodes = 0;
let drawCalls = 0;
let decodeImage: () => Promise<void> = async () => {};
class FakeImage {
  src = "";
  decoding = "";
  crossOrigin = "";
  naturalWidth = 4096;
  naturalHeight = 4096;
  decode() { imageDecodes++; return decodeImage(); }
}
const context = {
  scale() {}, clip() {}, save() {}, translate() {}, rotate() {}, restore() {},
  beginPath() {}, roundRect() {}, fill() {}, arc() {},
  drawImage() { drawCalls++; },
};
before(() => {
  Object.assign(globalThis, {
    Image: FakeImage,
    Path2D: class {},
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => context,
      toDataURL: (mime: string) => `data:${mime};base64,${Buffer.from("test pixels").toString("base64")}` }) },
  });
});
after(() => Object.assign(globalThis, originals));

describe("responsive artwork rendering", () => {
  it("uses small transparent screen images while retaining the original export dimensions", async () => {
    const url = "/api/ai/artwork/render-sizes";
    const preview = await getArtworkGuard("strat", url, defaultArtworkPlacement, "sss", "preview");
    const thumbnail = await getArtworkGuard("strat", url, defaultArtworkPlacement, "sss", "thumbnail");
    const exported = await getArtworkGuard("strat", url, defaultArtworkPlacement, "sss", "export");
    assert.deepEqual([preview.width, preview.height], [800, 1000]);
    assert.deepEqual([thumbnail.width, thumbnail.height], [240, 300]);
    assert.deepEqual([exported.width, exported.height], [1600, 2000]);
    assert.match(preview.dataUrl, /^data:image\/webp/);
    assert.match(thumbnail.dataUrl, /^data:image\/webp/);
    assert.match(exported.dataUrl, /^data:image\/png/);
    const tele = await getArtworkGuard("tele", url, defaultArtworkPlacement, "tele", "export");
    assert.deepEqual([tele.width, tele.height], [1600, 1400]);
  });

  it("shares one image download and one identical render between concurrent callers", async () => {
    const beforeDecodes = imageDecodes;
    const beforeDraws = drawCalls;
    const requests = Array.from({ length: 3 }, () => getArtworkGuard("strat", "/api/ai/artwork/shared-render", defaultArtworkPlacement, "hh", "preview"));
    const images = await Promise.all(requests);
    assert.equal(imageDecodes - beforeDecodes, 1);
    assert.equal(drawCalls - beforeDraws, 1);
    assert.equal(images[0], images[1]);
  });

  it("skips stale previews after loading without aborting another caller's shared image", async () => {
    let finish!: () => void;
    decodeImage = () => new Promise<void>(resolve => { finish = resolve; });
    const controller = new AbortController();
    const beforeDraws = drawCalls;
    const stale = getArtworkGuard("strat", "/api/ai/artwork/stale", defaultArtworkPlacement, "sss", "preview", controller.signal);
    const current = getArtworkGuard("strat", "/api/ai/artwork/stale", defaultArtworkPlacement, "hh", "preview");
    controller.abort();
    finish();
    await assert.rejects(stale, { name: "AbortError" });
    await current;
    assert.equal(drawCalls - beforeDraws, 1);
    decodeImage = async () => {};
  });

  it("retries a failed decode instead of retaining a rejected cache entry", async () => {
    decodeImage = async () => { throw new Error("temporary download failure"); };
    await assert.rejects(loadArtworkImage("/api/ai/artwork/retry"), /could not be loaded/);
    decodeImage = async () => {};
    const beforeDecodes = imageDecodes;
    await loadArtworkImage("/api/ai/artwork/retry");
    assert.equal(imageDecodes - beforeDecodes, 1);
  });

  it("bounds the render cache instead of keeping every slider position", async () => {
    const url = "/api/ai/artwork/cache-limit";
    for (let index = 0; index < 17; index++) {
      await getArtworkGuard("strat", url, { ...defaultArtworkPlacement, x: index / 100 }, "sss", "preview");
    }
    const beforeDraws = drawCalls;
    await getArtworkGuard("strat", url, { ...defaultArtworkPlacement, x: 0.16 }, "sss", "preview");
    assert.equal(drawCalls, beforeDraws);
    await getArtworkGuard("strat", url, defaultArtworkPlacement, "sss", "preview");
    assert.equal(drawCalls, beforeDraws + 1);
  });

  it("times out a stalled download and allows the user to retry", async (context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    try {
      decodeImage = () => new Promise<void>(() => {});
      const rejected = assert.rejects(loadArtworkImage("/api/ai/artwork/timeout"), /too long to load/);
      context.mock.timers.tick(60_001);
      await rejected;
    } finally {
      context.mock.timers.reset();
      decodeImage = async () => {};
    }
    const beforeDecodes = imageDecodes;
    await loadArtworkImage("/api/ai/artwork/timeout");
    assert.equal(imageDecodes - beforeDecodes, 1);
  });
});
