import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";

/** Der Inhalt der Apps, ausgeliefert unter einer eigenen Adresse wie in der App */
const ADRESSE = "http://app.localhost";
const ART: Record<string, string> = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  json: "application/json",
  png: "image/png",
  webp: "image/webp",
  woff2: "font/woff2",
};

test("App: ohne Server gegen die KI spielen, zum Server wechseln und zurück", async ({ page, baseURL }) => {
  const fehler: string[] = [];
  page.on("pageerror", (e) => fehler.push(e.message));
  await page.route(`${ADRESSE}/**`, async (r) => {
    const name = new URL(r.request().url()).pathname.slice(1) || "index.html";
    try {
      const body = await readFile(path.join("dist-app", path.normalize(name)));
      await r.fulfill({ body, contentType: ART[name.split(".").at(-1) ?? ""] ?? "application/octet-stream" });
    } catch {
      await r.fulfill({ status: 404 });
    }
  });
  const knopf = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto(`${ADRESSE}/`);
  await knopf("Gleich losspielen").click();
  await expect(knopf("Suche")).toBeEnabled({ timeout: 60_000 });
  await knopf("Suche").click();
  await page.getByRole("searchbox").fill("schweden");
  await page.keyboard.press("Enter");
  await knopf("Diesen Staat führen").click();
  await knopf("Schließen").click();
  await expect(page.getByRole("navigation", { name: "Führung" })).toBeVisible();

  await knopf("Einstellungen").click();
  const adresse = page.getByLabel("Einladungslink oder Adresse des Servers");
  await adresse.fill("http://unverschluesselt.de");
  await knopf("Server öffnen").click();
  await expect(page.getByRole("alert")).toContainText("keine gültige Adresse");
  await page.screenshot({ path: `test-results/bilder/${test.info().project.name}-app-server.png` });
  // Ein Einladungslink führt samt Code zum Server, der Vermerk für die App verschwindet aus der Adresse
  await adresse.fill(`${baseURL}/#einladung=TESTCODE`);
  await knopf("Server öffnen").click();
  await expect(knopf("Beitreten")).toBeVisible();
  expect(page.url()).toBe(`${baseURL}/#einladung=TESTCODE`);
  await page.reload();
  await knopf("Zurück zur Partie gegen die KI").click();
  // Die Partie auf dem Gerät ist noch da
  await expect(page.getByRole("navigation", { name: "Führung" })).toBeVisible({ timeout: 60_000 });
  expect(page.url()).toBe(`${ADRESSE}/`);
  expect(fehler).toEqual([]);
});

test("Im normalen Browser fehlt der Rückweg zur App", async ({ page, baseURL }) => {
  await page.goto(`${baseURL}/`);
  await expect(page.getByRole("heading", { name: "Weltlage" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Partie gegen die KI/ })).toHaveCount(0);
});
