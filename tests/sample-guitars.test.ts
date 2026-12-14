import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import {
  createInitialSamplePlacements,
  findCalibratedSampleForShape,
  findExactSampleGuitar,
  getSampleGuitar,
  sampleGuitars,
} from "../lib/ai/sampleGuitars";

describe("calibrated sample guitars", () => {
  it("recommends only calibrated Strat HSS and Tele single-coil combinations", () => {
    assert.deepEqual(
      sampleGuitars.map((guitar) => ({
        id: guitar.id,
        shape: guitar.shape,
        layout: guitar.layout,
        leftHanded: guitar.leftHanded,
      })),
      [
        {
          id: "strat-sunburst",
          shape: "strat",
          layout: "hss",
          leftHanded: false,
        },
        {
          id: "tele-butterscotch",
          shape: "tele",
          layout: "tele",
          leftHanded: false,
        },
      ],
    );
  });

  it("ships non-empty photo, contour mask, and hardware foreground assets within photo bounds", () => {
    for (const guitar of sampleGuitars) {
      for (const assetUrl of [
        guitar.photo.dataUrl,
        guitar.maskUrl,
        guitar.foregroundUrl,
      ]) {
        const diskPath = path.join(
          process.cwd(),
          "public",
          assetUrl.replace(/^\//, ""),
        );
        assert.equal(existsSync(diskPath), true, `Missing asset: ${assetUrl}`);
        assert.ok(statSync(diskPath).size > 1024, `Asset too small: ${assetUrl}`);
      }
      assert.ok(guitar.maskBounds.x >= 0);
      assert.ok(guitar.maskBounds.y >= 0);
      assert.ok(guitar.maskBounds.width > 200);
      assert.ok(guitar.maskBounds.height > 200);
      assert.ok(
        guitar.maskBounds.x + guitar.maskBounds.width <= guitar.photo.width,
      );
      assert.ok(
        guitar.maskBounds.y + guitar.maskBounds.height <= guitar.photo.height,
      );
    }
  });

  it("syncs right-handed Strat and Tele shapes to their calibrated pickup layouts and blocks uncalibrated or left-handed combinations", () => {
    const stratCalibrated = findCalibratedSampleForShape("strat", false);
    assert.equal(stratCalibrated?.id, "strat-sunburst");
    assert.equal(stratCalibrated?.layout, "hss");

    const teleCalibrated = findCalibratedSampleForShape("tele", false);
    assert.equal(teleCalibrated?.id, "tele-butterscotch");
    assert.equal(teleCalibrated?.layout, "tele");

    // Left-handed setups must never overlay onto right-handed studio guitars
    assert.equal(findCalibratedSampleForShape("strat", true), null);
    assert.equal(findCalibratedSampleForShape("tele", true), null);
    assert.equal(findExactSampleGuitar("strat", "hss", true), null);

    // Non-calibrated shapes keep single-guard view and invite user photo upload
    for (const uncalibrated of [
      "sg-full",
      "les-paul",
      "jazzmaster",
      "acoustic-teardrop",
      "p-bass",
      "tele-deluxe",
    ] as const) {
      assert.equal(findCalibratedSampleForShape(uncalibrated, false), null);
    }

    // Mismatched pickup layouts do not match the calibrated hardware photo
    assert.equal(findExactSampleGuitar("strat", "sss", false), null);
    assert.equal(findExactSampleGuitar("strat", "hh", false), null);
    assert.equal(findExactSampleGuitar("tele", "tele-humbucker", false), null);
    assert.equal(
      findExactSampleGuitar("strat", "hss", false)?.id,
      "strat-sunburst",
    );
    assert.equal(
      findExactSampleGuitar("tele", "tele", false)?.id,
      "tele-butterscotch",
    );
  });

  it("stores independent default placements per sample guitar", () => {
    const placements = createInitialSamplePlacements();
    placements["tele-butterscotch"].x = 0.24;
    placements["tele-butterscotch"].rotation = 18;

    assert.equal(placements["strat-sunburst"].x, 0);
    assert.equal(placements["strat-sunburst"].rotation, 0);
    assert.deepEqual(
      placements["strat-sunburst"],
      getSampleGuitar("strat-sunburst").defaultPlacement,
    );
  });

  it("keeps visual reference disclaimers and upload invitations in AiDesignStudio", () => {
    const studio = readFileSync("components/ai/AiDesignStudio.tsx", "utf8");

    assert.match(studio, /SampleGuitarStage/);
    assert.match(studio, /No calibrated sample guitar matches/);
    assert.match(
      studio,
      /Visual reference only — your pickguard maker verifies final dimensions/,
    );
  });
});
