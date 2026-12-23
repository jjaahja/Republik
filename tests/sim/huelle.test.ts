import { expect, it, vi } from "vitest";

vi.stubGlobal("__APP__", true);
const { serverAdresse } = await import("../../src/web/huelle.ts");

it("Die App nimmt Adressen und Einladungslinks an, aber nichts Unverschlüsseltes und nichts Ausführbares", () => {
  expect(serverAdresse(" weltlage.beispiel.workers.dev ")?.origin).toBe("https://weltlage.beispiel.workers.dev");
  expect(serverAdresse("https://weltlage.beispiel.workers.dev/#einladung=AB12")?.hash).toBe("#einladung=AB12");
  expect(serverAdresse("http://localhost:8787")?.origin).toBe("http://localhost:8787");
  for (const x of [
    "",
    "http://beispiel.de",
    "javascript:alert(1)",
    "https://bank.de@boese.de",
    "file:///etc/passwd",
    "tauri://localhost",
    "irgendwas",
    "data:text/html,x",
  ])
    expect(serverAdresse(x), x).toBeNull();
});
