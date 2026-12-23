/** Kernablauf zu zweit mit echten Browsern: Spielabend anlegen, einladen, Krieg führen, Waffenruhe, Gerät wechseln, Dauerwelt. */
import { type Browser, expect, type Page, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });
let anna: Page;
let ben: Page;
let besitzVorher = 0;
const probleme: string[] = [];
const BOESE = `<img src=x onerror="document.title='gehackt'">`;

/** Neue Person mit eigenem Browserprofil in der Bildschirmgröße des Projekts */
async function person(browser: Browser, wer: string): Promise<Page> {
  const { viewport, isMobile, hasTouch, baseURL, locale, timezoneId } = test.info().project.use;
  const c = await browser.newContext({ viewport, isMobile, hasTouch, baseURL, locale, timezoneId, deviceScaleFactor: isMobile ? 2 : 1 });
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
/** Zellen, die laut Server gerade jemand anderes beherrscht als zu Beginn. Fremde Teilsendungen werden mitgezählt. */
const besitz: Record<string, number> = {};
const lausche = (p: Page) =>
  p.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      const n = payload === "pong" ? null : (JSON.parse(String(payload)) as { t: string; d?: { besitz?: Record<string, number> } });
      if (n?.t === "stand") Object.assign(besitz, n.d?.besitz);
    }),
  );
const knopf = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" });
const bild = (p: Page, name: string) => p.screenshot({ path: `test-results/bilder/${test.info().project.name}-${name}.png` });
const bereit = (p: Page) => expect(knopf(p, "Suche")).toBeEnabled({ timeout: 30_000 });
/** Nichts darf seitlich aus dem Bild laufen, und Knöpfe müssen groß genug zum Tippen sein. */
async function passt(p: Page) {
  const fehler = await p.evaluate(() => {
    const b = document.documentElement.clientWidth;
    const f: string[] = document.documentElement.scrollWidth > b + 1 ? ["Seite zu breit"] : [];
    for (const e of document.querySelectorAll("button, input, select")) {
      // Bei Auswahlfeldern zählt die ganze Beschriftung als Tippfläche
      const r = (e.closest("label") ?? e).getBoundingClientRect();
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
/** Tafel über die Leiste öffnen. Am Handy verdeckt eine offene Tafel die Leiste. */
async function tafel(p: Page, name: "Heer" | "Rüstung" | "Außenpolitik" | "Meldungen") {
  const zu = p.getByRole("complementary").getByRole("button", { name: "Schließen" });
  if (await zu.count()) await zu.click();
  await p.getByRole("navigation", { name: "Führung" }).getByRole("button", { name }).click();
  await expect(p.getByRole("complementary", { name })).toBeVisible();
}
/** Zum Befehlen hält Anna an: Die Grafik läuft hier in Software und lässt bei vollem Tempo kaum Zeit für Klicks. */
const tempo = async (p: Page, stufe: 0 | 4) => {
  // Ohne Warten auf ein ruhiges Bild, sonst läuft der Krieg bis zur Kapitulation weiter
  await p.getByRole("radio", { name: stufe ? /^Stufe 4/ : "Pause" }).dispatchEvent("click");
  await expect(p.locator(".uhr")).toContainText(stufe ? " Uhr" : "angehalten");
};
const ebene = async (p: Page, name: string) => {
  const r = p.getByRole("radio", { name, exact: true });
  if (!(await r.isVisible())) await knopf(p, "Karte").click();
  await r.click();
};
const auskunft = (p: Page) => p.getByRole("complementary", { name: "Auskunft" });

test.beforeAll(async ({ browser }) => {
  anna = await person(browser, "Anna");
  lausche(anna);
  ben = await person(browser, "Ben");
});
test.afterAll(async () => {
  await anna.context().close();
  await ben.context().close();
});

test("Spielabend anlegen, die Karte erscheint", async () => {
  await anna.goto("/");
  await anna.getByLabel("Einrichtungsschlüssel").fill("falsch");
  await anna.getByLabel("Dein Name im Spiel").fill("Anna");
  await passt(anna);
  await bild(anna, "01-anmeldung");
  await knopf(anna, "Weiter").click();
  await expect(anna.getByRole("alert")).toBeVisible();
  await anna.getByLabel("Einrichtungsschlüssel").fill("nur-zum-testen");
  await knopf(anna, "Weiter").click();
  await anna.getByLabel("Name der Partie").fill("Freitagabend");
  await passt(anna);
  await bild(anna, "02-partien");
  await knopf(anna, "Partie anlegen").click();
  await bereit(anna);
  await expect(anna.locator(".uhr")).toContainText("1. Januar 2026");
  await expect(anna.locator(".uhr")).toContainText("angehalten");
  await passt(anna);
  await bild(anna, "03-karte");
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
  await bild(anna, "04-auskunft");
  await knopf(anna, "Schließen").click();
  const bilder = new Set<string>();
  for (const e of ["Gelände", "Menschen", "Verkehr", "Staaten"]) {
    await ebene(anna, e);
    await anna.waitForTimeout(700);
    await passt(anna);
    bilder.add((await anna.screenshot()).toString("base64"));
    await bild(anna, `05-${e.toLowerCase().replace("ä", "ae")}`);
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
  await suche(anna, "rumänien");
  await expect(auskunft(anna)).toContainText("Die KI führt diesen Staat.");
  await knopf(anna, "Diesen Staat führen").click();
  await expect(auskunft(anna)).toContainText("Du führst diesen Staat.");
  await expect(anna.locator(".mein")).toHaveText("Rumänien");
  await expect(anna.getByRole("radiogroup", { name: "Tempo" })).toBeVisible();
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
  await suche(ben, "rumänien");
  await expect(auskunft(ben)).toContainText("Geführt von Anna");
  await expect(knopf(ben, /führen|wechseln/)).toHaveCount(0);
  await suche(ben, "moldau");
  await knopf(ben, "Diesen Staat führen").click();
  // Anna sieht das ohne Neuladen
  const zeile = anna.locator(".leute li").filter({ hasText: "Ben" });
  await expect(zeile).toContainText("Moldau");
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
  await bild(anna, "06-leute");
  await anna.keyboard.press("Escape");
  await ben.keyboard.press("Escape");
});

test("Krieg erklären: Die Zeit läuft erst, wenn beide wollen", async () => {
  await suche(anna, "moldau");
  await knopf(anna, "Krieg erklären").click();
  await expect(auskunft(anna)).toContainText("Der Krieg beginnt nach");
  await passt(anna);
  await bild(anna, "07-kriegserklaerung");
  await knopf(anna, "Ja, Ultimatum stellen").click();
  await expect(auskunft(anna)).toContainText("Unser Ultimatum läuft");
  await expect(ben.locator(".meldungen")).toContainText("Ultimatum");
  await anna.getByRole("radio", { name: /^Stufe 4/ }).click();
  await expect(anna.locator(".tempo")).toContainText("Ben möchte eine Pause");
  await expect(anna.locator(".uhr")).toContainText("angehalten");
  await ben.getByRole("radio", { name: /^Stufe 4/ }).click();
  await expect(anna.locator(".uhr")).not.toContainText("angehalten");
  await expect(auskunft(anna)).toContainText("Wir sind im Krieg.", { timeout: 60_000 });
  await tempo(anna, 0);
});

test("Front zuweisen, Angriff planen, Gelände gewinnen", async () => {
  await tafel(anna, "Heer");
  await passt(anna);
  await bild(anna, "08-heer");
  await anna.locator(".armeen button").first().click();
  await knopf(anna, /^(An die Front|Anderer Abschnitt)$/).click();
  await expect(anna.getByRole("status").filter({ hasText: "Gegner" })).toBeVisible();
  // Ziele lassen sich antippen oder über die Suche wählen, hier über die Suche
  await suche(anna, "chișinău");
  const armee = anna.getByRole("complementary", { name: "Armee" });
  await expect(armee).toContainText("Hält die Front gegen Republik Moldau");
  await knopf(anna, "Angriffsziel setzen").click();
  await suche(anna, "chișinău");
  await expect(armee).toContainText("Bereitet den Angriff vor");
  await passt(anna);
  await bild(anna, "09-plan");
  await knopf(anna, "Angreifen").click();
  await expect(armee).toContainText("Greift an");
  await tempo(anna, 4);
  besitzVorher = Object.keys(besitz).length;
  await expect.poll(() => Object.keys(besitz).length, { timeout: 100_000, intervals: [200] }).toBeGreaterThan(besitzVorher);
  await tempo(anna, 0);
  await passt(anna);
  await bild(anna, "10-angriff");
});

test("Rüstung umstellen und Vorlage anlegen", async () => {
  await tafel(anna, "Rüstung");
  await anna.getByRole("radio", { name: "Wehrpflicht" }).click();
  await expect(anna.getByRole("radio", { name: "Wehrpflicht" })).toHaveAttribute("aria-checked", "true");
  await anna.getByRole("slider", { name: "Granaten" }).fill("40");
  await knopf(anna, "Umstellen").click();
  await expect(knopf(anna, "Umstellen")).toHaveCount(0);
  await passt(anna);
  await bild(anna, "11-ruestung");
  await tafel(anna, "Heer");
  await knopf(anna, "Neue Vorlage").click();
  await anna.getByLabel("Name", { exact: true }).fill("Donaubrigade");
  await knopf(anna, "Panzer erhöhen").click();
  await knopf(anna, "Speichern").click();
  await expect(anna.getByRole("complementary", { name: "Heer" })).toContainText("Donaubrigade");
  await ebene(anna, "Nachschub").catch(async () => {
    // Am Handy verdeckt die Tafel die Ebenen
    await knopf(anna, "Schließen").click();
    await ebene(anna, "Nachschub");
  });
  await anna.waitForTimeout(1200);
  await passt(anna);
  await bild(anna, "12-nachschub");
  await ebene(anna, "Staaten");
});

test("Waffenruhe anbieten und annehmen", async () => {
  await tafel(anna, "Außenpolitik");
  await expect(anna.locator(".krieg.unser")).toHaveCount(1);
  await knopf(anna, "Waffenruhe anbieten").click();
  await tafel(ben, "Außenpolitik");
  await expect(ben.getByRole("heading", { name: "Angebote an uns" })).toBeVisible();
  await passt(ben);
  await bild(ben, "13-angebot");
  await knopf(ben, "Annehmen").click();
  await expect(anna.locator(".krieg.unser")).toHaveCount(0);
  await expect(anna.locator(".punkte")).toContainText("Anna");
  await tafel(anna, "Meldungen");
  await expect(anna.locator(".berichte li").first()).toBeVisible();
  await passt(anna);
  await bild(anna, "14-meldungen");
  await knopf(anna, "Schließen").click();
});

test("Pause und Gerätewechsel", async ({ browser }) => {
  await anna.getByRole("radio", { name: /^Stufe 4/ }).click();
  await expect(anna.locator(".uhr")).not.toContainText("angehalten");
  await tempo(ben, 0);
  await expect(anna.locator(".uhr")).toContainText("angehalten");
  await knopf(anna, "Einstellungen").click();
  await passt(anna);
  await bild(anna, "15-einstellungen");
  await knopf(anna, "Code erzeugen").click();
  const code = (await anna.locator(".codeanzeige").textContent()) ?? "";
  await anna.keyboard.press("Escape");
  const neu = await person(browser, "Anna am zweiten Gerät");
  await neu.goto("/");
  await knopf(neu, /Gerät wechseln/).click();
  await neu.getByLabel("Gerätecode").fill(code);
  await knopf(neu, "Auf diesem Gerät weiterspielen").click();
  await expect(neu.locator(".mein")).toHaveText("Rumänien", { timeout: 30_000 });
  await neu.context().close();
});

test("Verbindungsabbruch: eine verlorene Aktion wird nachgeholt", async () => {
  let verschluckt = false;
  let trenne = () => {};
  await ben.routeWebSocket(/\/api\/p\/\w+\/ws/, (ws) => {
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
  await expect(ben.locator(".mein")).toHaveText(/Moldau/);
  await suche(ben, "kanada");
  verschluckt = true;
  await knopf(ben, "Hierher wechseln").click();
  await ben.waitForTimeout(800);
  await expect(ben.locator(".mein")).toHaveText(/Moldau/);
  verschluckt = false;
  trenne();
  await expect(ben.locator(".mein")).toHaveText("Kanada");
  await bild(ben, "16-kanada");
});

test("Daneben läuft eine Dauerwelt", async () => {
  await knopf(anna, "Einstellungen").click();
  await knopf(anna, "Zu meinen Partien").click();
  await expect(anna.locator(".partien li")).toHaveCount(1);
  await knopf(anna, "Neue Partie").click();
  await anna.getByRole("radio", { name: /Dauerwelt/ }).check({ force: true });
  await anna.getByLabel("Name der Partie").fill("Nebenher");
  await knopf(anna, "Partie anlegen").click();
  await bereit(anna);
  await expect(anna.locator(".uhr")).not.toContainText("angehalten");
  await expect(anna.getByRole("radiogroup", { name: "Tempo" })).toHaveCount(0);
  await knopf(anna, "Einstellungen").click();
  await knopf(anna, "Partie anhalten").click();
  await expect(anna.locator(".uhr")).toContainText("angehalten");
  await passt(anna);
  await bild(anna, "17-verwaltung");
  await knopf(anna, "Zu meinen Partien").click();
  await expect(anna.locator(".partien li")).toHaveCount(2);
  await anna.locator(".partien button").filter({ hasText: "Freitagabend" }).click();
  await expect(anna.locator(".mein")).toHaveText("Rumänien", { timeout: 30_000 });
});

test("keine Fehler in der Konsole", () => {
  expect(probleme).toEqual([]);
});
