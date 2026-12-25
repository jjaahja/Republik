import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BEGRIFFE } from "../../src/web/begriffe.tsx";

it("jede Erklärung ist kurz, hat gültige Zahlen und gehört zu einer Beschriftung", () => {
  const alles = readdirSync("src/web")
    .filter((n) => n.endsWith(".tsx") && n !== "begriffe.tsx")
    .map((n) => readFileSync(`src/web/${n}`, "utf8"))
    .join("");
  for (const [n, text] of Object.entries(BEGRIFFE)) {
    expect(text, n).not.toMatch(/undefined|NaN|Infinity/);
    expect(text.length, n).toBeLessThan(260);
    expect(alles, n).toContain(`"${n}"`);
  }
});
