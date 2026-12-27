import { expect, it } from "vitest";
import { cloudSperre, deute } from "../../scripts/deploy.ts";

it("nur eine eindeutige Antwort gilt als freier Name, alles andere bricht das Hochladen ab", () => {
  expect(deute(1, "This Worker does not exist on your account. [code: 10007]")).toBe("frei");
  expect(deute(0, "Created: 2026-12-27")).toBe("vorhanden");
  expect(deute(1, "Authentication error [code: 10000]")).toBe("unklar");
  expect(deute(1, "fetch failed 10007")).toBe("unklar");
  expect(deute(null, "")).toBe("unklar");
});

it("bei Cloudflare geht nur der Branch „live“ in den Worker „weltlage“ online", () => {
  const gut = { WORKERS_CI_BRANCH: "live", WRANGLER_CI_OVERRIDE_NAME: "weltlage" };
  expect(cloudSperre(gut)).toBeNull();
  expect(cloudSperre({ ...gut, EINRICHTUNGSSCHLUESSEL: "x".repeat(20) })).toBeNull();
  expect(cloudSperre({ ...gut, WORKERS_CI_BRANCH: "claude/irgendwas" })).toContain("live");
  expect(cloudSperre({})).toContain("unbekannt");
  expect(cloudSperre({ ...gut, WRANGLER_CI_OVERRIDE_NAME: "republik" })).toContain("republik");
  expect(cloudSperre({ ...gut, EINRICHTUNGSSCHLUESSEL: "kurz" })).toContain("20");
});
