import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";

/** Soloversion aus den Apps: Hier läuft die Einführung ganz ohne Server */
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
const EIGEN = "weltlage-probe-2";
const knopf = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" });
const lehre = (p: Page) => p.getByRole("region", { name: "Einführung" });
const schritt = (p: Page, n: number, titel: string) =>
  expect(lehre(p).locator("header")).toContainText(new RegExp(`Schritt ${n} von 8\\s*${titel}`), { timeout: 60_000 });
const bild = (p: Page, n: string) => p.screenshot({ path: `test-results/bilder/${test.info().project.name}-einfuehrung-${n}.png` });
const eigenerStand = (p: Page) => p.evaluate((f) => localStorage.getItem(f), EIGEN);

async function oeffne(page: Page) {
  const geladen: string[] = [];
  await page.route(`${ADRESSE}/**`, async (r) => {
    const name = new URL(r.request().url()).pathname.slice(1) || "index.html";
    geladen.push(name);
    try {
      const body = await readFile(path.join("dist-app", path.normalize(name)));
      await r.fulfill({ body, contentType: ART[name.split(".").at(-1) ?? ""] ?? "application/octet-stream" });
    } catch {
      await r.fulfill({ status: 404 });
    }
  });
  await page.goto(`${ADRESSE}/`);
  return geladen;
}
/** Der umrandete Knopf ist immer der, der weiterführt. Wer nur ihm folgt, muss ans Ziel kommen. */
async function folge(p: Page, name: string | RegExp) {
  const k = knopf(p, name).or(p.getByRole("radio", { name, exact: typeof name === "string" }));
  await expect(k.first()).toBeVisible();
  await expect(async () => {
    const [ring, ziel] = [await p.locator(".ring").boundingBox(), await k.first().boundingBox()];
    if (!ring || !ziel) throw new Error("kein Ring");
    expect(Math.abs(ring.x + 5 - ziel.x) + Math.abs(ring.y + 5 - ziel.y)).toBeLessThan(6);
  }).toPass({ timeout: 10_000 });
  await k.first().click();
}
/** Sucht einen Gefechtspunkt auf der Karte an seinem Ring aus Grün und Rot, möglichst nah an der Mitte */
async function gefechtspunkt(p: Page): Promise<[number, number]> {
  const punkt = await p.evaluate(() => {
    const e = [...document.querySelectorAll("canvas")].find((x) => x.getContext("2d"));
    const s = e?.getContext("2d");
    if (!e || !s) return null;
    const { data, width, height } = s.getImageData(0, 0, e.width, e.height);
    const f = width / e.clientWidth;
    const ist = (x: number, y: number) => {
      const i = (Math.round(y * f) * width + Math.round(x * f)) * 4;
      const [r = 0, g = 0, b = 0] = [data[i], data[i + 1], data[i + 2]];
      const nah = (u: number, v: number, w: number) => Math.abs(r - u) + Math.abs(g - v) + Math.abs(b - w) < 40;
      return nah(0x54, 0xd9, 0x99) || nah(0xff, 0x8f, 0x7d);
    };
    let best: [number, number] | null = null;
    let weit = Infinity;
    for (let y = 20; y < height / f - 20; y += 1)
      for (let x = 20; x < width / f - 20; x += 1) {
        const d = Math.hypot(x - e.clientWidth / 2, y - e.clientHeight / 2);
        if (d >= weit) continue;
        for (const r of [10.5, 12.5]) {
          let n = 0;
          for (let w = 0; w < 16; w++) if (ist(x + r * Math.cos(w * 0.3927), y + r * Math.sin(w * 0.3927))) n++;
          if (n >= 13) {
            best = [x, y];
            weit = d;
          }
        }
      }
    return best;
  });
  if (!punkt) throw new Error("kein Gefechtspunkt zu sehen");
  return punkt;
}
async function suche(p: Page, was: string) {
  await knopf(p, "Suche").click();
  await p.getByRole("searchbox").fill(was);
  await p.keyboard.press("Enter");
  await expect(p.getByRole("dialog")).toHaveCount(0);
}

test("Einführung von Anfang bis Ende, der eigene Spielstand bleibt unberührt", async ({ page }) => {
  test.setTimeout(240_000);
  const fehler: string[] = [];
  page.on("pageerror", (e) => fehler.push(e.message));
  await oeffne(page);
  // Beim ersten Öffnen wird gefragt, danach nie wieder
  await expect(knopf(page, "Einführung spielen")).toBeVisible();
  await bild(page, "0-frage");
  await knopf(page, "Gleich losspielen").click();
  await expect(knopf(page, "Suche")).toBeEnabled({ timeout: 60_000 });
  await suche(page, "schweden");
  await knopf(page, "Diesen Staat führen").click();
  await expect(page.locator(".mein")).toHaveText("Schweden");
  await page.reload();
  await expect(page.locator(".mein")).toHaveText("Schweden", { timeout: 60_000 });
  const vorher = await eigenerStand(page);
  expect(vorher).toBeTruthy();

  await knopf(page, "Einstellungen").click();
  await knopf(page, "Einführung spielen").click();
  await schritt(page, 1, "Karte bewegen");
  await expect(page.locator(".mein")).toHaveText("Spanien");
  await expect(knopf(page, "Suche")).toBeEnabled({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await bild(page, "1");
  const { width: w, height: h } = page.viewportSize() ?? { width: 0, height: 0 };
  await page.mouse.move(w / 2, h / 2 + 60);
  await page.mouse.down();
  await page.mouse.move(w / 2 + 70, h / 2 + 40, { steps: 6 });
  await page.mouse.up();

  await schritt(page, 2, "Front wählen");
  await folge(page, /^Heer/);
  await bild(page, "2");
  await folge(page, /^1\. Armee/);
  await folge(page, "Front wählen");
  await expect(lehre(page)).toContainText("leuchtende Grenze");
  await knopf(page, "Auf der Karte zeigen").click();
  await page.waitForTimeout(1500);
  await page.mouse.click(w / 2, h / 2);
  await expect(page.locator(".zielkarte")).toContainText("Front gegen Portugal");
  await bild(page, "2-front");
  await folge(page, "Front übernehmen");

  await schritt(page, 3, "Angriffslinie zeichnen");
  await expect(lehre(page)).toContainText("Lass dafür die Zeit laufen");
  await folge(page, /^Stufe 4,/);
  await expect(lehre(page)).toContainText("wähle „Angriffslinie“", { timeout: 60_000 });
  await folge(page, "Angriffslinie");
  await expect(lehre(page)).toContainText("an der Grenze entlang");
  await knopf(page, "Auf der Karte zeigen").click();
  await page.waitForTimeout(1500);
  await bild(page, "3-karte");
  const x = w / 2 - 45;
  await page.mouse.move(x, h / 2 - 40);
  await page.mouse.down();
  await page.mouse.move(x - 5, h / 2, { steps: 6 });
  await page.mouse.move(x, h / 2 + 90, { steps: 6 });
  await page.mouse.up();
  await bild(page, "3-linie");
  await folge(page, "Übernehmen");

  await schritt(page, 4, "Plan ausführen");
  await folge(page, /^Plan ausführen/);
  await schritt(page, 5, "Gefecht ansehen");
  await expect(lehre(page)).toContainText("Halte die Zeit an", { timeout: 90_000 });
  // Ein kurzes Gefecht kann vorbei sein, bevor man es antippt. Dann läuft die Zeit weiter bis zum nächsten.
  await expect(async () => {
    const text = await lehre(page).innerText();
    if (text.includes("Lass dafür")) await folge(page, /^Stufe 4,/);
    if (!text.includes("Halte die Zeit an")) throw new Error("noch kein Gefecht");
    if ((await page.getByRole("radio", { name: "Pause" }).getAttribute("aria-checked")) !== "true") await folge(page, "Pause");
    if (await knopf(page, "Schließen").isVisible()) await folge(page, "Schließen");
    await knopf(page, "Auf der Karte zeigen").click({ timeout: 2000 });
    await page.waitForTimeout(1500);
    await bild(page, "5");
    const [x, y] = await gefechtspunkt(page);
    await page.mouse.click(x, y);
    await expect(knopf(page, "Verlauf")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 90_000 });
  await bild(page, "5-leiste");
  await knopf(page, "Verlauf").click();
  await expect(page.getByRole("complementary", { name: "Gefecht" })).toBeVisible();
  await knopf(page, "Was heißt Frontbreite?").click();
  await expect(knopf(page, "Was heißt Frontbreite?")).toHaveAttribute("aria-expanded", "true");
  await bild(page, "6");

  await schritt(page, 6, "Nachschub ansehen");
  // Die Ebenen liegen hinter einem Knopf, am Handy verdeckt ihn die offene Tafel
  if (w < 900) await folge(page, "Schließen");
  await folge(page, "Karte");
  await folge(page, "Nachschub");
  await schritt(page, 7, "Gelände gewinnen");
  await folge(page, /^Stufe 4,/);
  await schritt(page, 8, "Frieden schließen");
  await bild(page, "8");
  await folge(page, /^Außenpolitik/);
  await folge(page, "Frieden aushandeln");
  await folge(page, "Vertrag anbieten");
  await expect(lehre(page)).toContainText("Geschafft", { timeout: 60_000 });
  await bild(page, "9-fertig");

  // Wiederholen beginnt von vorn, Beenden führt zurück
  await knopf(page, "Noch einmal").click();
  await schritt(page, 1, "Karte bewegen");
  await expect(page.locator(".uhr")).toContainText("1. Jan");
  await knopf(page, "Einführung beenden").click();
  await expect(page.locator(".mein")).toHaveText("Schweden", { timeout: 60_000 });
  await expect(lehre(page)).toHaveCount(0);
  expect(await eigenerStand(page)).toBe(vorher);
  await page.reload();
  await expect(page.locator(".mein")).toHaveText("Schweden", { timeout: 60_000 });
  expect(fehler).toEqual([]);
});

test("Mit Server: Die Einführung lädt erst auf Wunsch und braucht den Server nicht", async ({ page, baseURL }) => {
  const geladen: string[] = [];
  page.on("request", (r) => geladen.push(r.url()));
  await page.goto(`${baseURL}/`);
  await expect(page.getByRole("heading", { name: "Weltlage" })).toBeVisible();
  expect(geladen.filter((u) => /einfuehrung|leitung|streitkraefte/i.test(u))).toEqual([]);
});
