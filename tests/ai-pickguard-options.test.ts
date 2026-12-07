import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getArtworkPickupOpenings } from "../lib/ai/artwork";
import { aiPickguardShapes, getAiPickguardShape, getAiPickupLayout, normalizeAiPickupLayout } from "../lib/ai/pickguardOptions";

describe("AI pickguard configuration", () => {
  it("resolves restored incompatible choices to a shape's usable default", () => {
    assert.equal(getAiPickguardShape("removed-shape").id, "strat");
    assert.equal(normalizeAiPickupLayout("tele", "hh"), "tele");
    assert.equal(normalizeAiPickupLayout("jazzmaster", "sss"), "jm-jm");
    assert.equal(normalizeAiPickupLayout("strat", "hh"), "hh");
    for (const shape of aiPickguardShapes) {
      assert.ok(shape.layouts.some(layout => layout.id === shape.defaultLayout));
      assert.equal(getAiPickupLayout(shape.id, "retired-layout").id, shape.defaultLayout);
    }
  });

  it("renders each family with a distinct silhouette and usable opening geometry", () => {
    assert.equal(new Set(aiPickguardShapes.map(shape => shape.edge)).size, aiPickguardShapes.length);
    assert.equal(new Set(aiPickguardShapes.map(shape => shape.id)).size, aiPickguardShapes.length);
    for (const shape of aiPickguardShapes) {
      assert.ok(shape.width > 0 && shape.height > 0);
      assert.match(shape.edge, /^M.*Z$/);
      assert.equal(new Set(shape.layouts.map(layout => layout.id)).size, shape.layouts.length);
      for (const layout of shape.layouts) {
        for (const [x, y, width, height, rotation = 0, radius = 0] of layout.openings) {
          assert.ok([x, y, width, height, rotation, radius].every(Number.isFinite));
          assert.ok(width > 0 && height > 0);
          assert.ok(x >= 0 && y >= 0 && x + width <= shape.width && y + height <= shape.height);
        }
      }
    }
  });

  it("gives each layout in a shape its own readable opening description", () => {
    for (const shape of aiPickguardShapes) {
      const descriptions = shape.layouts.map(layout => layout.description.trim());
      assert.ok(descriptions.every(Boolean), shape.id);
      assert.equal(new Set(descriptions).size, shape.layouts.length, shape.id);
    }
  });

  it("keeps Tele bridge pickups outside the guard across all neck-route variants", () => {
    for (const id of ["tele", "tele-custom", "tele-thinline-69"] as const) {
      for (const layout of getAiPickguardShape(id).layouts) {
        assert.ok(layout.openings.length <= 1, `${id} / ${layout.id}`);
      }
    }
    assert.equal(getAiPickupLayout("tele", "esquire").openings.length, 0);
    assert.notDeepEqual(getAiPickupLayout("tele", "neck-hb").openings, getAiPickupLayout("tele", "tele").openings);
    assert.equal(getAiPickupLayout("tele-thinline-72", "wide-range-hh").openings.length, 2);
  });

  it("distinguishes Jazzmaster, P90, regular and Wide Range humbucker cutouts", () => {
    const jm = getAiPickupLayout("jazzmaster", "jm-jm").openings;
    const p90 = getAiPickupLayout("jazzmaster", "p90-p90").openings;
    const hh = getAiPickupLayout("jazzmaster", "hh").openings;
    assert.notDeepEqual(jm, p90);
    assert.notDeepEqual(jm, hh);
    assert.ok(jm[0][3] > p90[0][3]);
    assert.notDeepEqual(getAiPickupLayout("tele-deluxe", "wide-range-hh").openings, getAiPickupLayout("tele-deluxe", "hh").openings);
  });

  it("uses adjacent edge clearances for small guards instead of enclosed pickup holes", () => {
    for (const id of ["sg-small", "les-paul", "es-335"] as const) {
      for (const layout of getAiPickguardShape(id).layouts) assert.deepEqual(layout.openings, []);
    }
  });

  it("shows a staggered split-coil P opening and only the neck J opening", () => {
    const p = getAiPickupLayout("p-bass", "split-p").openings;
    assert.equal(p.length, 2);
    assert.notEqual(p[0][0], p[1][0]);
    assert.notEqual(p[0][1], p[1][1]);
    assert.equal(getAiPickupLayout("j-bass", "j-neck").openings.length, 1);
  });

  it("slants the Strat SSS bridge single-coil opening like a real Stratocaster guard", () => {
    const openings = getAiPickupLayout("strat", "sss").openings;
    assert.equal(openings.length, 3);
    assert.ok((openings[2][4] ?? 0) > 0);
  });

  it("includes acoustic and high-demand electric/bass pickguard families", () => {
    for (const id of [
      "acoustic-teardrop",
      "acoustic-hummingbird",
      "acoustic-j45",
      "stingray",
      "lp-junior",
      "ibanez-rg",
      "pacifica",
      "flying-v",
      "explorer",
    ] as const) {
      const shape = getAiPickguardShape(id);
      assert.equal(shape.id, id);
    }
    for (const id of ["acoustic-teardrop", "acoustic-hummingbird", "acoustic-j45"] as const) {
      const shape = getAiPickguardShape(id);
      assert.equal(shape.group, "Acoustic");
      assert.deepEqual(shape.screws, []);
      assert.deepEqual(shape.controls, []);
      assert.deepEqual(getAiPickupLayout(id, shape.defaultLayout).openings, []);
    }
  });

  it("returns independent renderer coordinates without allowing catalog mutation", () => {
    const openings = getArtworkPickupOpenings("strat", "hss");
    const originalX = openings[0][0];
    openings[0][0] = -100;
    assert.equal(getArtworkPickupOpenings("strat", "hss")[0][0], originalX);
  });
});
