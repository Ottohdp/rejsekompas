// @vitest-environment node
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { atlasLeaves } from "./leaves";

it("has a local SVG for every destination postcard and fallback", () => {
  expect(new Set(atlasLeaves.map((leaf) => leaf.id)).size).toBe(atlasLeaves.length);
  for (const leaf of atlasLeaves) {
    expect(existsSync(resolve("public", "atlas", `${leaf.slug}.svg`)), leaf.id).toBe(true);
  }
  expect(existsSync(resolve("public", "postcard.svg"))).toBe(true);
});


it("uses consistent 5:3 local illustrations within the file size budget", () => {
  for (const leaf of atlasLeaves) {
    const path = resolve("public", "atlas", `${leaf.slug}.svg`);
    const svg = readFileSync(path, "utf8");
    expect(svg, leaf.id).toMatch(/viewBox="0 0 600 360"/);
    expect(statSync(path).size, leaf.id).toBeLessThanOrEqual(25 * 1024);
    expect(svg, leaf.id).not.toMatch(/<(?:script|foreignObject|image)\b|(?:href|src)\s*=\s*["'](?:https?:|\/\/)/i);
  }
});
