import { expect, it } from "vitest";
import { deute } from "../../scripts/deploy.ts";

it("nur eine eindeutige Antwort gilt als freier Name, alles andere bricht das Hochladen ab", () => {
  expect(deute(1, "This Worker does not exist on your account. [code: 10007]")).toBe("frei");
  expect(deute(0, "Created: 2026-12-27")).toBe("vorhanden");
  expect(deute(1, "Authentication error [code: 10000]")).toBe("unklar");
  expect(deute(1, "fetch failed 10007")).toBe("unklar");
  expect(deute(null, "")).toBe("unklar");
});
