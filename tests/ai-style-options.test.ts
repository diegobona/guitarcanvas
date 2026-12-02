import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { designStyleGroups, designStyles, type DesignStyle } from "../lib/ai/contracts";
import { buildArtworkPrompt } from "../lib/ai/prompts";

describe("AI artwork style options", () => {
  it("retains saved-session IDs while providing 25 distinct, grouped creative directions", () => {
    const ids = new Set<string>(designStyles.map((style) => style.id));
    assert.equal(designStyles.length, 25);
    assert.equal(ids.size, designStyles.length);
    for (const id of ["custom", "botanical", "japanese", "geometric", "psychedelic", "minimal"]) {
      assert.ok(ids.has(id), `Existing sessions must still accept ${id}`);
    }
    assert.deepEqual(new Set(designStyles.map((style) => style.group)), new Set(designStyleGroups));
    assert.equal(new Set(designStyles.map((style) => style.promptHint)).size, designStyles.length);
    for (const style of designStyles) {
      assert.ok(style.description.trim().length > 15, `${style.id} needs a useful browsing description`);
      assert.ok(style.promptHint.trim().length > 60, `${style.id} needs semantic direction, not just a renamed label`);
    }
  });

  it("accepts every style and puts its semantic direction into all three generation variants", () => {
    const brief = "Muted violet and ivory, abstract dragonflies, no flowers";
    for (const style of designStyles) {
      for (const slot of [0, 1, 2]) {
        const prompt = buildArtworkPrompt(brief, style.id, slot);
        assert.ok(prompt.includes(style.promptHint), `${style.id} must affect generation`);
        assert.ok(prompt.includes(`Customer's creative brief: ${brief}`));
        assert.match(prompt, /customer's stated colors, subject, mood and requested changes take priority/i);
        assert.match(prompt, /Do not draw a guitar, pickguard silhouette, screw holes/);
        assert.match(prompt, /Do not imitate named artists, reproduce logos, or copy exact commercial designs/);
      }
    }
    const outputs = [0, 1, 2].map((slot) => buildArtworkPrompt(brief, "paisley", slot));
    assert.equal(new Set(outputs).size, 3, "Initial concepts should retain their separate composition directions");
  });

  it("preserves revision identity and customer changes instead of restarting a concept", () => {
    const instruction = "Keep the owl and composition; replace warm brown with turquoise";
    const prompt = buildArtworkPrompt("An owl in a moonlit forest", "wildlife", 1, instruction);
    assert.ok(prompt.includes(instruction));
    assert.match(prompt, /preserving its core composition and identity/);
    assert.ok(!prompt.includes("Direction two:"));
    assert.ok(!prompt.includes("as inspiration for this new composition"));
  });

  it("uses the free-form direction as a defensive fallback for stale, unknown styles", () => {
    const prompt = buildArtworkPrompt("Simple blue lines", "removed-style" as DesignStyle, 0);
    assert.ok(prompt.includes(designStyles[0].promptHint));
    assert.ok(!prompt.includes("undefined"));
  });
});
