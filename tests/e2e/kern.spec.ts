/** Kernablauf mit echten Browsern: anlegen, Karte bedienen, einladen, Staat wählen, chatten, Gerät wechseln, Verbindung verlieren. */
import { type Browser, expect, type Page, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });
let anna: Page;
let ben: Page;
const probleme: string[] = [];
const BOESE = `<img src=x onerror="document.title='gehackt'">`;

/** Neue Person mit eigenem Browserprofil in der Bildschirmgröße des Projekts */
async function person(browser: Browser, wer: string): Promise<Page> {
  const { viewport, isMobile, hasTouch, baseURL, locale, timezoneId } = test.info().project.use;
  const c = await browser.newContext({ viewport, isMobile, hasTouch, baseURL, locale, timezoneId, deviceScaleFactor: 2 });
  const p = await c.newPage();
  p.setDefaultTimeout(15_000);
  p.on("pageerror", (e) => probleme.push(`${wer}: ${e.message}`));
  p.on("console", (m) => {
    // Der Browser meldet jede abgelehnte Antwort und jeden gewollten Verbindungsabbruch selbst
    if (m.type() === "error" && !/Failed to load resource|WebSocket connection|ERR_INTERNET_DISCONNECTED/.test(m.text()))
      probleme.push(`${wer}: ${m.text()}`);
  });
  return p;
}
const knopf = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" });
const bild = (p: Page, name: string) => p.screenshot({ path: `test-results/bilder/${test.info().project.name}-${name}.png` });
const bereit = (p: Page) => expect(knopf(p, "Suche")).toBeEnabled({ timeout: 30_000 });
/** Nichts darf seitlich aus dem Bild laufen, und Knöpfe müssen groß genug zum Tippen sein. */
async function passt(p: Page) {
  const fehler = await p.evaluate(() => {
    const b = document.documentElement.clientWidth;
    const f: string[] = document.documentElement.scrollWidth > b + 1 ? ["Seite zu breit"] : [];
    for (const e of document.querySelectorAll("button, input, select")) {
      const r = e.getBoundingClientRect();
      if (!r.width) continue;
      const n = e.textContent?.slice(0, 30) || e.getAttribute("aria-label") || e.id;
      if (r.right > b + 1 || r.left < -1) f.push(`${n}: ragt hinaus`);
      if (r.height < 43) f.push(`${n}: nur ${r.height} px hoch`);
    }
    return f;
  });
  expect(fehler).toEqual([]);
}
async function suche(p: Page, was: string) {
  await knopf(p, "Suche").click();
  await p.getByRole("searchbox").fill(was);
  await p.keyboard.press("Enter");
  await expect(p.getByRole("dialog")).toHaveCount(0);
}
const auskunft = (p: Page) => p.getByRole("complementary", { name: "Auskunft" });

test.beforeAll(async ({ browser }) => {
  anna = await person(browser, "Anna");
  ben = await person(browser, "Ben");
});
test.afterAll(async () => {
  await anna.context().close();
  await ben.context().close();
});

test("Partie anlegen, die Karte erscheint", async () => {
  await anna.goto("/");
  await anna.getByLabel("Einrichtungsschlüssel").fill("falsch");
  await anna.getByLabel("Dein Name im Spiel").fill("Anna");
  await passt(anna);
  await bild(anna, "01-anmeldung");
  await knopf(anna, "Partie anlegen").click();
  await expect(anna.getByRole("alert")).toBeVisible();
  await anna.getByLabel("Einrichtungsschlüssel").fill("nur-zum-testen");
  await knopf(anna, "Partie anlegen").click();
  await bereit(anna);
  await expect(anna.locator(".uhr")).toContainText("1. Januar 2026");
  await passt(anna);
  await bild(anna, "02-karte");
});

test("Tippen wählt den Ort, alle Ebenen zeichnen etwas", async () => {
  const g = await anna.locator(".globus canvas").first().boundingBox();
  if (!g) throw new Error("Leinwand fehlt");
  await anna.mouse.click(g.x + g.width / 2, g.y + g.height / 2);
  await expect(auskunft(anna)).toContainText("Diese Zelle");
  await expect(auskunft(anna).getByRole("heading", { level: 2 })).toHaveText(/Italien|Österreich|Slowenien|Kroatien/);
  await knopf(anna, "Schließen").click();
  await suche(anna, "ukraine");
  await expect(auskunft(anna)).toContainText("Hauptstadt");
  await expect(auskunft(anna)).toContainText("Kiew");
  await anna.waitForTimeout(1500);
  await passt(anna);
  await bild(anna, "03-auskunft");
  await knopf(anna, "Schließen").click();
  const bilder = new Set<string>();
  for (const e of ["Gelände", "Menschen", "Verkehr", "Staaten"]) {
    await anna.getByRole("radio", { name: e }).click();
    await anna.waitForTimeout(700);
    await passt(anna);
    bilder.add((await anna.screenshot()).toString("base64"));
    await bild(anna, `04-${e.toLowerCase().replace("ä", "ae")}`);
  }
  expect(bilder.size).toBe(4);
});

test("Ziehen dreht, die Vorbereitung eines Bildes bleibt kurz", async () => {
  const cdp = await anna.context().newCDPSession(anna);
  await cdp.send("Performance.enable");
  // Viermal langsamer als hier entspricht grob einem Mittelklassehandy
  if (test.info().project.name.startsWith("handy")) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const skript = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "ScriptDuration")?.value ?? 0;
  await anna.evaluate(() => {
    const w = window as unknown as { bilder: number };
    w.bilder = 0;
    const z = () => {
      w.bilder++;
      requestAnimationFrame(z);
    };
    requestAnimationFrame(z);
  });
  const vorher = await anna.screenshot();
  const s0 = await skript();
  const t0 = Date.now();
  const g = await anna.locator(".globus canvas").first().boundingBox();
  if (!g) throw new Error("Leinwand fehlt");
  const [x, y] = [g.x + g.width / 2, g.y + g.height / 2];
  await anna.mouse.move(x, y);
  await anna.mouse.down();
  for (let i = 1; i <= 15; i++) await anna.mouse.move(x - i * 8, y - i * 3);
  await anna.mouse.up();
  const dauer = Date.now() - t0;
  const bilder = await anna.evaluate(() => (window as unknown as { bilder: number }).bilder);
  const jeBild = ((await skript()) - s0) * 1000;
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  console.log(
    `${test.info().project.name}: ${bilder} Bilder in ${dauer} ms (Grafik in Software), Skript ${(jeBild / bilder).toFixed(1)} ms je Bild`,
  );
  expect(jeBild / bilder).toBeLessThan(12);
  expect((await anna.screenshot()).equals(vorher)).toBe(false);
});

test("Staat übernehmen", async () => {
  await suche(anna, "frankreich");
  await knopf(anna, "Diesen Staat führen").click();
  await expect(auskunft(anna)).toContainText("Du führst diesen Staat.");
  await expect(anna.locator(".mein")).toHaveText("Frankreich");
});

test("Freund kommt über den Einladungslink und sieht, was vergeben ist", async () => {
  await knopf(anna, "Leute").click();
  const link = (await anna.locator(".einladung .link").textContent()) ?? "";
  expect(link).toContain("#einladung=");
  await ben.goto(link);
  await expect(ben.getByLabel("Einladungscode")).toHaveCount(0);
  await ben.getByLabel("Dein Name im Spiel").fill("Ben");
  await knopf(ben, "Beitreten").click();
  await bereit(ben);
  expect(ben.url()).not.toContain("einladung");
  await suche(ben, "frankreich");
  await expect(auskunft(ben)).toContainText("Geführt von Anna");
  await expect(knopf(ben, /führen|wechseln/)).toHaveCount(0);
  await suche(ben, "vereinigte staaten");
  await knopf(ben, "Diesen Staat führen").click();
  // Anna sieht das ohne Neuladen
  const zeile = anna.locator(".leute li").filter({ hasText: "Ben" });
  await expect(zeile).toContainText("Vereinigte Staaten");
  await expect(zeile).toContainText("online");
});

test("Chat kommt sofort an, bleibt Text und kann privat sein", async () => {
  await knopf(ben, "Leute").click();
  await ben.getByLabel("Nachricht").fill(`Hallo Anna ${BOESE}`);
  await knopf(ben, "Senden").click();
  await expect(anna.locator(".zeilen")).toContainText(BOESE);
  await expect(anna.locator(".zeilen img")).toHaveCount(0);
  await expect(anna).toHaveTitle("Weltlage");
  await anna.getByLabel("Gespräch").selectOption({ label: "Nur mit Ben" });
  await anna.getByLabel("Nachricht").fill("Unter uns");
  await anna.getByLabel("Nachricht").press("Enter");
  await expect(anna.locator(".zeilen")).toContainText("Unter uns");
  await expect(ben.locator(".zeilen")).not.toContainText("Unter uns");
  await ben.getByLabel("Gespräch").selectOption({ label: "Nur mit Anna" });
  await expect(ben.locator(".zeilen")).toContainText("Unter uns");
  await passt(anna);
  await bild(anna, "05-leute");
  await anna.keyboard.press("Escape");
  await ben.keyboard.press("Escape");
});

test("Pause und Gerätewechsel", async ({ browser }) => {
  await knopf(anna, "Einstellungen").click();
  await knopf(anna, "Partie anhalten").click();
  await expect(ben.locator(".uhr")).toContainText("angehalten");
  await expect(knopf(anna, "Partie fortsetzen")).toBeVisible();
  await passt(anna);
  await bild(anna, "06-einstellungen");
  await knopf(anna, "Partie fortsetzen").click();
  await expect(ben.locator(".uhr")).not.toContainText("angehalten");
  await knopf(anna, "Code erzeugen").click();
  const code = (await anna.locator(".codeanzeige").textContent()) ?? "";
  await anna.keyboard.press("Escape");
  const neu = await person(browser, "Anna am zweiten Gerät");
  await neu.goto("/");
  await knopf(neu, /Gerät wechseln/).click();
  await neu.getByLabel("Gerätecode").fill(code);
  await knopf(neu, "Auf diesem Gerät weiterspielen").click();
  await expect(neu.locator(".mein")).toHaveText("Frankreich", { timeout: 30_000 });
  await neu.context().close();
});

test("Verbindungsabbruch: eine verlorene Aktion wird nachgeholt", async () => {
  let verschluckt = false;
  let trenne = () => {};
  await ben.routeWebSocket(/\/api\/ws/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => {
      if (!verschluckt) server.send(m);
    });
    server.onMessage((m) => ws.send(m));
    trenne = () => {
      void server.close();
      void ws.close({ code: 1012 });
    };
  });
  await ben.goto("/");
  await bereit(ben);
  await expect(ben.locator(".mein")).toHaveText("Vereinigte Staaten");
  await suche(ben, "kanada");
  verschluckt = true;
  await knopf(ben, "Hierher wechseln").click();
  await ben.waitForTimeout(800);
  await expect(ben.locator(".mein")).toHaveText("Vereinigte Staaten");
  verschluckt = false;
  trenne();
  await expect(ben.locator(".mein")).toHaveText("Kanada");
  await bild(ben, "07-kanada");
});

test("keine Fehler in der Konsole", () => {
  expect(probleme).toEqual([]);
});
