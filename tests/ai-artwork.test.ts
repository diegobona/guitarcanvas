import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import { unzipSync, strFromU8 } from "fflate";
import { getArtworkPickupOpenings, getArtworkRenderPlan, normalizeArtworkPlacement } from "../lib/ai/artwork";
import { buildDesignPack, buildDesignPackReadme, buildDesignReferencePdf, decodeImageDataUrl, type PreparedDesignPack } from "../lib/ai/designPack";
import { aiPickguardShapes } from "../lib/ai/pickguardOptions";

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGNU97ZmwAaYsIoOWgkAjMIAvd+Y62gAAAAASUVORK5CYII=";
const input: PreparedDesignPack = {
  artwork: { dataUrl: png, width: 8, height: 8 },
  guard: { dataUrl: png, width: 8, height: 8 },
  prompt: "黑金配色，日式波浪",
  style: "japanese",
  shape: "strat",
  layout: "hss",
  placement: { x: 0.15, y: -0.2, scale: 1.5, rotation: 25 },
  designId: "sample-design",
  revision: "金色少一点",
};

function pdfTextContent(pdf: Uint8Array): string {
  const source = Buffer.from(pdf).toString("latin1");
  return [...source.matchAll(/\bstream\r?\n([\s\S]*?)\r?\nendstream/g)].map(match => {
    try { return inflateSync(Buffer.from(match[1], "latin1")).toString("latin1"); }
    catch { return match[1]; }
  }).join("\n");
}

describe("AI artwork placement", () => {
  it("keeps every canvas corner inside the source image across rotation, pan and aspect ratios", () => {
    const viewport = { width: 400, height: 500 };
    for (const source of [{ width: 4096, height: 4096 }, { width: 3000, height: 1000 }, { width: 900, height: 2000 }]) {
      for (const rotation of [0, 27, 45, 90, 167, 220, 315]) {
        for (const scale of [1, 1.5, 3]) {
          for (const [x, y] of [[0, 0], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
            const plan = getArtworkRenderPlan(viewport, source, { x, y, scale, rotation });
            const angle = plan.rotation * Math.PI / 180;
            for (const [cornerX, cornerY] of [[0, 0], [400, 0], [400, 500], [0, 500]]) {
              const dx = cornerX - plan.centerX;
              const dy = cornerY - plan.centerY;
              const localX = Math.cos(angle) * dx + Math.sin(angle) * dy;
              const localY = -Math.sin(angle) * dx + Math.cos(angle) * dy;
              assert.ok(Math.abs(localX) <= plan.width / 2 + 0.00001);
              assert.ok(Math.abs(localY) <= plan.height / 2 + 0.00001);
            }
          }
        }
      }
    }
  });

  it("rejects invalid image sizes and normalizes unsafe placement values", () => {
    assert.throws(() => getArtworkRenderPlan({ width: 400, height: 500 }, { width: 0, height: 100 }, input.placement), /positive/);
    assert.deepEqual(normalizeArtworkPlacement({ x: NaN, y: 9, scale: Infinity, rotation: -30 }), { x: 0, y: 0.5, scale: 1, rotation: 330 });
  });

  it("provides two humbuckers for HH, mixed HSS openings, and a fixed Tele neck opening", () => {
    const hh = getArtworkPickupOpenings("strat", "hh");
    const hss = getArtworkPickupOpenings("strat", "hss");
    const sss = getArtworkPickupOpenings("strat", "sss");
    assert.equal(hh.length, 2);
    assert.equal(hss.length, 3);
    assert.equal(sss.length, 3);
    assert.ok(hss[2][3] > sss[2][3]);
    assert.equal(hss[0][3], sss[0][3]);
    assert.deepEqual(getArtworkPickupOpenings("tele", "hh"), getArtworkPickupOpenings("tele", "tele"));
    assert.equal(getArtworkPickupOpenings("tele", "tele").length, 1);
  });
});

describe("AI design pack files", () => {
  it("includes the chosen guitar or bass family and full pickup labels in the maker's reference", () => {
    for (const shape of aiPickguardShapes) {
      for (const layout of shape.layouts) {
        const readme = buildDesignPackReadme({ ...input, shape: shape.id, layout: layout.id, style: "cosmic" });
        assert.ok(readme.includes(`Visual shape: ${shape.label}`));
        assert.ok(readme.includes(`Pickup layout: ${layout.label}`));
        assert.ok(readme.includes(shape.note));
        assert.match(readme, /Style: Cosmic & nebula/);
        assert.match(readme, /not 1:1 fit-check templates/);
      }
    }
  });

  it("packages the standalone source unchanged with a two-page PDF and UTF-8 instructions", async () => {
    const files = unzipSync(await buildDesignPack(input));
    assert.deepEqual(Object.keys(files).sort(), ["README.txt", "design-reference.pdf", "final-artwork.png", "pickguard-visual.png"].sort());
    assert.deepEqual(files["final-artwork.png"], decodeImageDataUrl(png));
    const readme = strFromU8(files["README.txt"]);
    assert.ok(readme.includes(input.prompt));
    assert.ok(readme.includes(input.revision!));
    assert.match(readme, /not 1:1/);
    assert.match(readme, /8 x 8 pixels/);
    const pdfText = Buffer.from(files["design-reference.pdf"]).toString("latin1");
    assert.ok(pdfText.startsWith("%PDF-"));
    assert.equal((pdfText.match(/\/Type \/Page\b/g) ?? []).length, 2);
  });

  it("adds a third reference page when a guitar mockup is provided", async () => {
    const pdf = await buildDesignReferencePdf({ ...input, mockup: input.artwork });
    assert.equal((Buffer.from(pdf).toString("latin1").match(/\/Type \/Page\b/g) ?? []).length, 3);
  });

  it("makes a standalone PDF describe separate downloads without claiming a README is attached", async () => {
    const pdf = await buildDesignReferencePdf(input, { standalone: true });
    const text = pdfTextContent(pdf);
    assert.match(text, /Download the original image separately/);
    assert.match(text, /Your pickguard placement is shown on page 2/);
    assert.doesNotMatch(text, /README\.txt|included separately in this pack/);
    assert.match(text, /Strat-style/);
    assert.match(text, /1\.50x/);
    assert.match(text, /25 degrees/);
    assert.match(text, /NOT 1:1/);
  });

  it("retains the ZIP's full-prompt instructions in its enclosed PDF", async () => {
    const files = unzipSync(await buildDesignPack(input));
    assert.match(pdfTextContent(files["design-reference.pdf"]), /README\.txt/);
    assert.ok(strFromU8(files["README.txt"]).includes(input.prompt));
  });

  it("does not label JPEG bytes as a final PNG", async () => {
    await assert.rejects(buildDesignPack({ ...input, artwork: { ...input.artwork, dataUrl: png.replace("image/png", "image/jpeg") } }), /as PNG/);
    assert.throws(() => decodeImageDataUrl("https://example.com/art.png"), /PNG or JPEG/);
  });
});
