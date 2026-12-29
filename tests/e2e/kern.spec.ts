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
    for (const e of document.querySelectorAll(".auskunft")) if (e.scrollWidth > e.clientWidth + 1) f.push("Tafel zu breit");
    for (const e of document.querySelectorAll("button, input, select")) {
      // Bei Auswahlfeldern zählt die ganze Beschriftung als Tippfläche
      const r = (e.closest("label") ?? e).getBoundingClientRect();
      if (!r.width) continue;
      const n = e.textContent?.slice(0, 30) || e.getAttribute("aria-label") || e.id;
      // In der wischbaren Zeile der Armeen zählt nur die Zeile selbst
      const zeile = e.closest(".armeekarten > ul, .befehlszeile")?.getBoundingClientRect() ?? r;
      if (zeile.right > b + 1 || zeile.left < -1) f.push(`${n}: ragt hinaus`);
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
async function tafel(p: Page, name: "Heer" | "Luft" | "See" | "Rüstung" | "Außenpolitik" | "Meldungen") {
  const zu = p.getByRole("complementary").getByRole("button", { name: "Schließen" });
  if (await zu.count()) await zu.click();
  // Am Handy teilen sich Luft und See einen Eintrag, umgeschaltet wird in der Tafel
  const schmal = (p.viewportSize()?.width ?? 0) < 900;
  const eintrag = schmal && (name === "Luft" || name === "See") ? "Luft und See" : name;
  await p.getByRole("navigation", { name: "Führung" }).getByRole("button", { name: eintrag }).click();
  if (schmal && name === "See") await p.getByRole("complementary").getByRole("radio", { name: "See", exact: true }).click();
  await expect(p.getByRole("complementary", { name })).toBeVisible();
}
/** Zum Befehlen hält Anna an: Die Grafik läuft hier in Software und lässt bei vollem Tempo kaum Zeit für Klicks. */
const tempo = async (p: Page, stufe: 0 | 4) => {
  // Ohne Warten auf ein ruhiges Bild, sonst läuft der Krieg bis zur Kapitulation weiter
  await p.getByRole("radio", { name: stufe ? /^Stufe 4/ : "Pause" }).dispatchEvent("click");
  await expect(p.locator(".uhr")).toContainText(stufe ? " Uhr" : "angehalten");
};
const ebene = async (p: Page, name: string) => {
  const r = p.getByRole("radiogroup", { name: "Kartenebene" }).getByRole("radio", { name, exact: true });
  if (!(await r.isVisible())) await knopf(p, "Karte").click();
  await r.click();
};
/** Diese Ebene ist auf der Karte zu sehen. Am Handy verdeckt die Tafel die Auswahl. */
const zeigt = (p: Page, name: string) =>
  expect(
    p.getByRole("radiogroup", { name: "Kartenebene", includeHidden: true }).getByRole("radio", { name, exact: true, includeHidden: true }),
  ).toHaveAttribute("aria-checked", "true");
/** Ort eines eigenen Schilds nahe dieser Stelle. Die Auskunft am Mauszeiger verrät, ob dort eins steht. Was in „ohne“ steht, zählt nicht. */
async function findeSchild(p: Page, x: number, y: number, ohne: string[] = []): Promise<[number, number]> {
  for (let r = 0; r < 90; r += 14)
    for (let w = 0; w < (r ? 12 : 1); w++) {
      const o: [number, number] = [x + r * Math.cos((w * Math.PI) / 6), y + r * Math.sin((w * Math.PI) / 6)];
      await p.mouse.move(...o);
      const text = await p.getByRole("tooltip").allInnerTexts();
      if (/^(.* Armee|\d+ Armeen|Ohne Armee)[^\n]* bei /.test(text[0] ?? "") && !ohne.includes(text[0] ?? "")) return o;
    }
  throw new Error("kein eigenes Schild zu sehen");
}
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
  // Die Einführung läuft im Browser, danach steht wieder die Liste da
  await knopf(anna, "Einführung spielen").click();
  await expect(anna.getByRole("region", { name: "Einführung" })).toContainText("Schritt 1 von 8");
  await expect(anna.locator(".mein")).toHaveText("Spanien");
  await knopf(anna, "Einführung beenden").click();
  await anna.getByLabel("Name der Partie").fill("Freitagabend");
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
  await knopf(anna, /^(Front wählen|Andere Front)$/).click();
  await expect(anna.getByRole("status").filter({ hasText: "leuchtende Front" })).toBeVisible();
  // Eine Front lässt sich antippen oder über die Suche wählen, hier über die Suche
  await suche(anna, "chișinău");
  const wahl = anna.locator(".zielkarte");
  await expect(wahl).toContainText("Front gegen Republik Moldau");
  await expect(wahl).toContainText(/\d+ km/);
  await passt(anna);
  await bild(anna, "09-front");
  await knopf(anna, "Front übernehmen").click();
  await expect(anna.getByText(/Die Armee übernimmt rund [\d.]+ km Front/)).toBeVisible();
  const armee = anna.getByRole("complementary", { name: "Armee" });
  await expect(armee).toContainText("Hält die Front gegen Republik Moldau");
  await knopf(anna, "Einzelne Ziele, Zeitplan, Art").click();
  const plan = anna.getByRole("complementary", { name: "Angriffsplan" });
  await expect(plan).toContainText("Noch kein Ziel");
  await passt(anna);
  await knopf(anna, "Ziel auf der Karte wählen").click();
  await suche(anna, "chișinău");
  await expect(anna.locator(".zielkarte")).toContainText("ohne Gegenwehr rund");
  // Vor dem Angriff steht eine Spanne, keine Zahl, mit Dauer, Verlusten und Gründen
  const karte = anna.locator(".zielkarte .aussicht");
  await expect(karte).toContainText(/Aussicht: (\d+ bis \d+|(unter|über) \d+) %/);
  await expect(karte).toContainText(/Eigene Verluste: meist [\d.]+ bis [\d.]+ Soldaten/);
  await expect(karte.locator(".gruende li").first()).toBeVisible();
  await passt(anna);
  await bild(anna, "09-ziel");
  await knopf(anna, "Als Ziel übernehmen").click();
  // Die zweite Etappe liegt auf der Karte ein Stück nördlich der Hauptstadt
  await expect(anna.locator(".zielkarte")).toHaveCount(0);
  const { width: breit, height: hoch } = anna.viewportSize() ?? { width: 0, height: 0 };
  await anna.mouse.click(breit / 2 + 20, hoch / 2 - 90);
  await expect(anna.locator(".zielkarte")).toContainText("Republik Moldau");
  await knopf(anna, "Als 2. Etappe übernehmen").click();
  await knopf(anna, "Fertig").click();
  await expect(plan.locator(".etappen li")).toHaveCount(2);
  await expect(plan.locator(".etappen li").nth(1)).toContainText(/Aussicht .+ %/);
  await anna.getByRole("radio", { name: "Durchbruch" }).click();
  await expect(anna.getByRole("radio", { name: "Durchbruch" })).toHaveAttribute("aria-checked", "true");
  await anna.getByLabel("Greift an").selectOption({ label: "einige Stunden später" });
  await expect(plan.getByRole("group", { name: "Verzögerung" })).toBeVisible();
  await anna.getByLabel("Greift an").selectOption({ label: "mit dem Startbefehl" });
  await expect(plan.getByText("Verzögerung")).toHaveCount(0);
  await passt(anna);
  await bild(anna, "09-plan");
  await anna.getByLabel("Nach dem letzten Ziel").selectOption({ label: "weiter vorrücken" });
  await expect(plan).toContainText("sucht sich selbst die nächste Stadt");
  await knopf(anna, "Zurück").click();
  // Wenn-dann-Befehl, Verteidigung und General
  await knopf(anna, "Befehl hinzufügen").click();
  await anna.getByLabel(/^Wenn/).selectOption({ label: "der Gegner einbricht" });
  await anna.getByLabel(/^Dann/).selectOption({ label: "auf die Rückfalllinie gehen" });
  await expect(armee).toContainText("Dafür braucht die Armee eine Rückfalllinie");
  await passt(anna);
  await knopf(anna, "Befehl geben").click();
  await expect(armee.locator(".regeln li")).toContainText(/Wenn der Gegner in \d+ Stunden 2 Zellen nimmt: auf die Rückfalllinie gehen/);
  await anna.getByRole("radio", { name: "Beweglich" }).click();
  await expect(anna.getByRole("radio", { name: "Beweglich" })).toHaveAttribute("aria-checked", "true");
  await expect(armee.getByRole("heading", { name: /^General [A-Z]/ })).toBeVisible();
  await expect(armee.locator(".eigenschaften li").nth(1)).toContainText("%");
  await passt(anna);
  await bild(anna, "09-fuehrung");
  await expect(armee).toContainText("Bereitet den Angriff vor");
  await expect(armee).toContainText("Etappe 1 von 2");
  await expect(armee).toContainText(/Vorbereitet zu \d+ %, bringt \+\d+ % Wirkung/);
  await knopf(anna, "Plan ausführen").click();
  await expect(armee).toContainText("Greift zur nächsten Stunde an");
  await tempo(anna, 4);
  besitzVorher = Object.keys(besitz).length;
  await expect.poll(() => Object.keys(besitz).length, { timeout: 100_000, intervals: [200] }).toBeGreaterThan(besitzVorher);
  await tempo(anna, 0);
  await expect(armee).toContainText(/Greift an|Sammelt sich/);
  await passt(anna);
  await bild(anna, "10-angriff");
  // Die laufende Operation lässt sich schon auswerten
  await armee.locator(".operationen button").first().click();
  const bericht = anna.getByRole("complementary", { name: "Auswertung" });
  await expect(bericht).toContainText(/Genommen[1-9]\d* Zelle/);
  await expect(bericht).toContainText("Was den Ausschlag gab");
  await expect(bericht).toContainText(/Aussicht \d+ bis \d+ %/);
  await passt(anna);
  await bild(anna, "10-auswertung");
  await knopf(anna, "Zurück").click();
  await expect(armee).toBeVisible();
});

test("Armeegruppe führen und Brigaden einzeln befehligen", async () => {
  // Aus vier Brigaden der ersten Armee entsteht eine zweite
  await tafel(anna, "Heer");
  await anna.locator(".armeen button").first().click();
  for (let n = 0; n < 4; n++) await anna.locator(".brigaden input").nth(n).check();
  await knopf(anna, "4 Brigaden selbst führen").click();
  await knopf(anna, "Neue Armee daraus").click();
  await passt(anna);
  await knopf(anna, "Armee bilden").click();
  await expect(anna.locator(".armeen button")).toHaveCount(2);
  await knopf(anna, "Armeegruppe bilden").click();
  const haken = anna.locator("form .brigaden input");
  await haken.nth(0).check();
  await haken.nth(1).check();
  await anna.getByLabel("Name der Armeegruppe").fill("Gruppe Pruth");
  await knopf(anna, "Bilden").click();
  await anna.locator(".gruppenkopf").click();
  const gruppe = anna.getByRole("complementary", { name: "Armeegruppe" });
  await expect(gruppe).toContainText("2 Armeen mit");
  await passt(anna);
  await bild(anna, "10-gruppe");
  await knopf(anna, /^(Front wählen|Andere Front)$/).click();
  await suche(anna, "chișinău");
  await expect(anna.locator(".zielkarte")).toContainText("2 Armeen teilen es sich lückenlos");
  await knopf(anna, "Front übernehmen").click();
  await expect(anna.getByText(/2 Armeen teilen sich rund [\d.]+ km Front/)).toBeVisible();
  // Schwerpunkt setzen, die Stärke ändern
  const schwer = anna.getByLabel("Armee im Schwerpunkt");
  await schwer.selectOption({ index: 1 });
  await anna.getByRole("radio", { name: "Stark" }).click();
  await expect(anna.getByRole("radio", { name: "Stark" })).toHaveAttribute("aria-checked", "true");
  await expect(gruppe).toContainText("Die anderen Armeen geben bis zu 65 %");
  await passt(anna);
  await bild(anna, "10-schwerpunkt");
  await expect(gruppe.getByRole("button", { name: /^Grenze zu .+ verschieben$/ }).first()).toBeVisible();
  // Angriffslinie mit dem Finger zeichnen: erst ein Zug, dann ein Stützpunkt, einer davon wird zurückgenommen
  await knopf(anna, "Angriffslinie").click();
  await suche(anna, "chișinău");
  await anna.waitForTimeout(1000);
  await expect(anna.locator(".zielkarte")).toContainText("Angriffslinie");
  const mitte = anna.viewportSize() ?? { width: 0, height: 0 };
  await anna.mouse.move(mitte.width / 2, mitte.height / 2 - 20);
  await anna.mouse.down();
  await anna.mouse.move(mitte.width / 2 + 10, mitte.height / 2 - 70, { steps: 5 });
  await anna.mouse.move(mitte.width / 2 + 5, mitte.height / 2 - 130, { steps: 5 });
  await anna.mouse.up();
  await expect(anna.locator(".zielkarte")).toContainText(/\d+ km/);
  await passt(anna);
  await bild(anna, "10-linie");
  await knopf(anna, "Rückgängig").click();
  await expect(anna.locator(".zielkarte")).not.toContainText(/\d+ km/);
  await knopf(anna, "Rückgängig").click();
  await expect(anna.locator(".zielkarte")).toHaveCount(0);
  await knopf(anna, "Abbrechen").click();
  await knopf(anna, "Einzelne Ziele, Zeitplan, Art").click();
  // Die zweite Armee bekommt eine eigene Aufgabe, die erste behält ihren Plan
  await anna.locator(".beteiligt button").nth(2).click();
  await anna.getByRole("radio", { name: "Fesseln" }).click();
  await expect(anna.locator(".beteiligt button").nth(2)).toContainText("Fesseln");
  await expect(anna.locator(".beteiligt button").nth(1)).toContainText("Durchbruch");
  await passt(anna);
  await bild(anna, "10-gruppenplan");
  // Zange: zwei Arme, ein Treffpunkt. Danach greifen beide zugleich an, die Etappen bleiben änderbar.
  await knopf(anna, /^Zange (neu )?planen$/).click();
  await passt(anna);
  await knopf(anna, "Treffpunkt auf der Karte wählen").click();
  await suche(anna, "chișinău");
  await expect(anna.getByRole("complementary", { name: "Angriffsplan" })).toContainText("Beide greifen zugleich an");
  await passt(anna);
  await bild(anna, "10-zange");
  await knopf(anna, "Zurück").click();
  await expect(gruppe).toContainText("2 Armeen");
  // Verbände mit einem Rahmen wählen und selbst losschicken
  await tafel(anna, "Heer");
  await knopf(anna, "Verbände auf der Karte wählen").click();
  await expect(anna.getByRole("status").filter({ hasText: "Gewählt: 0" })).toBeVisible();
  const { width: b, height: h } = anna.viewportSize() ?? { width: 0, height: 0 };
  await anna.mouse.move(b * 0.05, h * 0.27);
  await anna.mouse.down();
  await anna.mouse.move(b * 0.5, h * 0.5);
  await anna.mouse.move(b * 0.95, h * 0.8);
  await anna.mouse.up();
  await expect(anna.getByRole("status").filter({ hasText: /Gewählt: [1-9]/ })).toBeVisible();
  await knopf(anna, "Fertig").click();
  // Die Karte bleibt frei: Befehle stehen in der Leiste, die Tafel kommt erst auf Wunsch
  const leiste = anna.getByRole("region", { name: "Armeen führen" });
  const befehl = (name: string) => leiste.getByRole("toolbar").getByRole("button", { name, exact: true });
  await expect(anna.getByRole("complementary")).toHaveCount(0);
  await expect(leiste).toContainText(/\d+ Brigaden/);
  await expect(befehl("General")).toHaveAttribute("aria-disabled", "true");
  await passt(anna);
  await bild(anna, "10-auswahl");
  await befehl("Mehr").click();
  await expect(anna.getByRole("complementary", { name: "Auswahl" })).toContainText(/Brigade/);
  await passt(anna);
  await knopf(anna, "Schließen").click();
  await expect(leiste.getByRole("toolbar")).toHaveCount(0);
});

test("Brigaden auf der Karte führen: Kampfgruppe, Vorschau, gemeinsam angreifen, ziehen", async () => {
  const pc = (anna.viewportSize()?.width ?? 0) >= 900;
  const leiste = anna.getByRole("region", { name: "Armeen führen" });
  const befehl = (name: string) => leiste.getByRole("toolbar").getByRole("button", { name, exact: true });
  // Zwei Brigaden als Kampfgruppe merken und wieder aufrufen
  await tafel(anna, "Heer");
  await anna.locator(".armeen button").first().click();
  for (let n = 0; n < 2; n++) await anna.locator(".brigaden input").nth(n).check();
  await knopf(anna, "2 Brigaden selbst führen").click();
  await knopf(anna, "Auf der Karte führen").click();
  await expect(leiste).toContainText("2 Brigaden");
  await befehl("Merken").click();
  const gruppe = leiste.getByRole("button", { name: "Kampfgruppe 1, 2 Brigaden" });
  await expect(gruppe).toHaveAttribute("aria-pressed", "true");
  await knopf(anna, "Auswahl aufheben").click();
  await expect(gruppe).toHaveAttribute("aria-pressed", "false");
  if (pc) await anna.keyboard.press("Alt+1");
  else await gruppe.click();
  await expect(leiste).toContainText("Kampfgruppe 1, 2 Brigaden");
  // Vor dem Angriff steht da, was er bringt. Beide warten aufeinander.
  if (pc) await anna.keyboard.press("g");
  else await befehl("Gemeinsam").click();
  await suche(anna, "chișinău");
  const karte = anna.getByRole("region", { name: "Vorschau des Befehls" });
  await expect(karte).toContainText("Angriff auf Chișinău");
  await expect(karte).toContainText(/Alle (bereit in|stehen bereit)/);
  await expect(karte.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await karte.getByLabel("Angriff beginnt").selectOption({ index: 5 });
  await expect(karte).toContainText(/Beginnt am \d/);
  await passt(anna);
  await bild(anna, "10-vorschau");
  await karte.getByLabel("Angriff beginnt").selectOption({ index: 0 });
  await knopf(anna, "Gemeinsam angreifen").click();
  await expect(karte).toHaveCount(0);
  await expect(befehl("Stopp")).toHaveAttribute("aria-disabled", "false");
  await befehl("Stopp").click();
  await expect(befehl("Stopp")).toHaveAttribute("aria-disabled", "true");
  await befehl("General").click();
  await expect(befehl("General")).toHaveAttribute("aria-disabled", "true");
  // Noch einmal dieselbe Gruppe fährt hin, ihr Schild steht dann nahe der Mitte. Von dort lässt es sich ziehen.
  // Andere Schilde daneben gehören nicht zur Auswahl, sie bewegen nur die Karte. Losgelassen wird auf freiem Gelände.
  const { width: b, height: h } = anna.viewportSize() ?? { width: 0, height: 0 };
  const hinweis = anna.getByRole("tooltip");
  const fremd: string[] = [];
  for (let zieht = false; !zieht; ) {
    await gruppe.click();
    await anna.waitForTimeout(1500);
    const schild = await findeSchild(anna, b / 2, h / 2, fremd);
    fremd.push(await hinweis.innerText());
    await anna.mouse.down();
    await anna.mouse.move(schild[0] - 15, schild[1] + 40, { steps: 6 });
    await anna.mouse.move(schild[0] - 25, schild[1] + 70, { steps: 4 });
    zieht = /^(Angriff auf|Marsch nach) /.test((await hinweis.allInnerTexts())[0] ?? "");
    if (!zieht) await anna.mouse.up();
  }
  await expect(hinweis).toContainText(/^(Angriff auf|Marsch nach) /);
  await bild(anna, "10-ziehen");
  await anna.mouse.up();
  await expect(befehl("Stopp")).toHaveAttribute("aria-disabled", "false");
  await befehl("Stopp").click();
  await befehl("General").click();
  await befehl("Vergessen").click();
  await expect(leiste.getByRole("button", { name: /^Kampfgruppe/ })).toHaveCount(0);
  await knopf(anna, "Auswahl aufheben").click();
});

test("Armeegruppe über die Leiste führen: wählen, Ziel, Start, Halt", async () => {
  // Am PC mit Tasten, am Handy mit dem Finger
  const pc = (anna.viewportSize()?.width ?? 0) >= 900;
  const leiste = anna.getByRole("region", { name: "Armeen führen" });
  const befehl = (name: string, taste: string) =>
    pc ? anna.keyboard.press(taste) : leiste.getByRole("button", { name, exact: true }).click();
  await expect(leiste.getByRole("toolbar")).toHaveCount(0);
  if (pc) await anna.keyboard.press("1");
  else await leiste.getByRole("button", { name: /^Auswahl Gruppe Pruth/ }).click();
  await expect(leiste.getByRole("button", { name: /^Auswahl Gruppe Pruth, 2 Armeen/ })).toHaveAttribute("aria-pressed", "true");
  // Die Karte bleibt frei, es öffnet sich keine Tafel
  await expect(anna.getByRole("complementary")).toHaveCount(0);
  await expect(leiste.getByRole("toolbar", { name: "Befehle" })).toBeVisible();
  await expect(leiste.getByRole("button", { name: "Keil", exact: true })).toHaveAttribute("aria-disabled", "true");
  await passt(anna);
  await bild(anna, "11-leiste");
  await befehl("Ziel", "z");
  // Das Ziel steht schon im Plan der Zange, angreifen geht trotzdem gleich von hier
  await suche(anna, "chișinău");
  await expect(anna.locator(".zielkarte")).toContainText("Chișinău");
  await passt(anna);
  await bild(anna, "11-ziel");
  await knopf(anna, /sofort angreifen$/i).click();
  await expect(leiste.getByRole("button", { name: "Halt", exact: true })).toHaveAttribute("aria-disabled", "false");
  await expect(leiste.getByRole("button", { name: "Start", exact: true })).toHaveAttribute("aria-disabled", "true");
  await befehl("Halt", "h");
  await expect(leiste.getByRole("button", { name: "Halt", exact: true })).toHaveAttribute("aria-disabled", "true");
  // Eine einzelne Armee der Gruppe, danach alles wieder abwählen
  await leiste.locator(".armeekarte").first().click();
  await expect(leiste.getByRole("button", { name: "Keil", exact: true })).toHaveAttribute("aria-disabled", "false");
  if (pc) await anna.keyboard.press("Escape");
  else
    await leiste
      .locator(".armeekarte")
      .first()
      .click({ modifiers: ["Shift"] });
  await expect(leiste.getByRole("toolbar")).toHaveCount(0);
});

test("Angriff auf der Karte planen: ziehen, zurücknehmen, Gruppe allein starten, Variante vergleichen", async () => {
  // Am PC mit Tasten, am Handy Schritt für Schritt mit dem Finger
  const pc = (anna.viewportSize()?.width ?? 0) >= 900;
  if (pc) await anna.keyboard.press("p");
  else await knopf(anna, /^Planen/).click();
  const ansicht = anna.getByRole("region", { name: "Angriff planen" });
  const schritt = async (name: string) => {
    if (!pc) await ansicht.getByRole("tab", { name, exact: true }).click();
  };
  const werkzeug = (name: string, taste: string) =>
    pc ? anna.keyboard.press(taste) : ansicht.getByRole("button", { name, exact: true }).click();
  const ziele = ansicht.locator(".planziele button");
  await expect(ansicht).toBeVisible();
  await expect(ansicht.locator(".plangruppe").first()).toHaveAttribute("aria-pressed", "true");
  await passt(anna);
  await bild(anna, "12-planung");
  // Nur eine Armee der Gruppe, sie bekommt ein eigenes Ziel
  if (!pc) await schritt("Ziel");
  await ansicht.getByRole("group", { name: "Armeen, für die geplant wird" }).getByRole("button").nth(1).click();
  await schritt("Ziel");
  await passt(anna);
  while (await ziele.count()) {
    const n = await ziele.count();
    await ziele.first().click();
    await knopf(anna, "Streichen").click();
    await expect(ziele).toHaveCount(n - 1);
  }
  await werkzeug("Ziel", "z");
  await suche(anna, "chișinău");
  await expect(anna.locator(".zielkarte")).toContainText("Chișinău");
  await passt(anna);
  await knopf(anna, "Als Ziel übernehmen").click();
  await expect(ziele).toHaveCount(1);
  // Das Ziel mit Maus oder Finger ein Stück nach Norden ziehen, dann alles zurück und wieder vor
  if ((await ziele.first().getAttribute("aria-pressed")) === "true") await ziele.first().click();
  await ziele.first().click();
  await anna.waitForTimeout(1500);
  const { width, height } = anna.viewportSize() ?? { width: 0, height: 0 };
  // Die Karte setzt das gewählte Ziel in die Mitte des freien Teils
  const oben = height * 0.54;
  await bild(anna, "12-griff");
  await anna.mouse.move(width / 2, oben / 2);
  await anna.mouse.down();
  await anna.mouse.move(width / 2 + 10, oben / 2 - 40, { steps: 6 });
  await anna.mouse.move(width / 2 + 15, oben / 2 - 95, { steps: 6 });
  await expect(ansicht.locator(".zugtext")).toContainText(/Neues Ziel: .*km weiter/);
  await bild(anna, "12-ziehen");
  await anna.mouse.up();
  await expect(ziele.first()).not.toContainText("Chișinău");
  const nun = (await ziele.first().locator("strong").textContent()) ?? "";
  await knopf(anna, "Rückgängig").click();
  await expect(ziele.first()).toContainText("Chișinău");
  if (pc) await anna.keyboard.press("Control+y");
  else await knopf(anna, "Wiederholen").click();
  await expect(ziele.first()).toContainText(nun);
  // Dasselbe ohne Ziehen: versetzen und den Ort suchen
  if ((await ziele.first().getAttribute("aria-pressed")) !== "true") await ziele.first().click();
  await knopf(anna, "Versetzen").click();
  await suche(anna, "chișinău");
  await expect(ziele.first()).toContainText("Chișinău");
  await ansicht.getByRole("radio", { name: "Einschließen" }).click();
  await expect(ziele.first()).toContainText("einschließen");
  await passt(anna);
  await bild(anna, "12-ziel");
  // Wo lohnt es sich? Zahlen an der Front, Orte mit Grund
  await werkzeug("Lohnt es?", "w");
  await expect(ansicht.getByRole("list", { name: "Farben an der Front" })).toBeVisible();
  await expect(ansicht.getByText("Rechnet …")).toHaveCount(0, { timeout: 30_000 });
  await expect(ansicht.locator(".lohnziele li, .lohnziele + p, .stufen + p").first()).toBeVisible();
  await passt(anna);
  await bild(anna, "12-lohnt");
  await werkzeug("Lohnt es?", "w");
  // Eine Linie zeichnen, ihr Ende hängt an der Karte wie jedes Ziel
  await werkzeug("Linie", "l");
  await expect(anna.getByRole("status").filter({ hasText: /Zeichne|Linie/ })).toBeVisible();
  await bild(anna, "12-linie");
  await anna.mouse.move(width / 2 - 10, oben / 2 - 10);
  await anna.mouse.down();
  await anna.mouse.move(width / 2 + 10, oben / 2 + 20, { steps: 5 });
  await anna.mouse.move(width / 2 + 25, oben / 2 + 50, { steps: 5 });
  await anna.mouse.up();
  await expect(anna.locator(".zielkarte")).toContainText(/\d+ km/);
  await knopf(anna, "Abbrechen").click();
  // Variante: kopieren, ändern, beide durchspielen, nehmen
  await schritt("Start");
  await knopf(anna, "Plan als Variante kopieren").click();
  await expect(ansicht.getByRole("radio", { name: "Variante", exact: true })).toHaveAttribute("aria-checked", "true");
  await expect(ansicht).toContainText("Noch gleicht die Variante deinem Plan");
  await expect(knopf(anna, "Beide durchspielen")).toBeDisabled();
  await schritt("Ziel");
  if ((await ziele.first().getAttribute("aria-pressed")) !== "true") await ziele.first().click();
  await ansicht.getByRole("radio", { name: "Nehmen" }).click();
  await expect(ziele.first()).not.toContainText("einschließen");
  await ansicht.getByRole("radio", { name: "Dein Plan", exact: true }).click();
  await expect(ziele.first()).toContainText("einschließen");
  await ansicht.getByRole("radio", { name: "Variante", exact: true }).click();
  await schritt("Start");
  await expect(ansicht).toContainText(/Chișinău nehmen, vorher einschließen/);
  await knopf(anna, "Beide durchspielen").click();
  await expect(ansicht.locator(".vergleich")).toBeVisible({ timeout: 120_000 });
  await expect(ansicht.locator(".vergleich")).toContainText("Dein Plan");
  await expect(ansicht.locator(".vergleich")).toContainText("Dauer, wenn es gelingt");
  await passt(anna);
  await bild(anna, "12-variante");
  await knopf(anna, "Diese Variante nehmen").click();
  await expect(knopf(anna, "Plan als Variante kopieren")).toBeVisible();
  await schritt("Ziel");
  await expect(ziele.first()).not.toContainText("einschließen");
  // Nur diese Armee greift an, die andere wartet
  await schritt("Start");
  await knopf(anna, "Plan ausführen").click();
  await schritt("Gruppe");
  await expect(ansicht.locator(".plangruppe").first()).toContainText(/1 von 2 greifen an|greift an/);
  await ansicht
    .getByRole("button", { name: / anhalten$/ })
    .first()
    .click();
  await expect(ansicht.getByRole("button", { name: / anhalten$/ })).toHaveCount(0);
  await passt(anna);
  await knopf(anna, "Planung schließen").click();
  await expect(ansicht).toHaveCount(0);
});

test("Operation in Phasen planen, verschieben, starten und eine Phase anhalten", async () => {
  await tafel(anna, "Heer");
  // Dritte Armee, damit jede Phase eine hat
  await anna.locator(".armeen button").first().click();
  for (let n = 0; n < 2; n++) await anna.locator(".brigaden input").nth(n).check();
  await knopf(anna, "2 Brigaden selbst führen").click();
  await knopf(anna, "Neue Armee daraus").click();
  await knopf(anna, "Armee bilden").click();
  // Danach öffnet sich das Heer von selbst
  await expect(anna.locator(".armeen button")).toHaveCount(3);
  await tafel(anna, "Heer");
  await knopf(anna, "Operation planen").click();
  await anna.getByLabel("Name der Operation").fill("Pruth");
  const felder = anna.locator(".zuteilung label").filter({ hasNotText: ", alle" }).locator("select");
  await expect(felder).toHaveCount(3);
  for (const n of [0, 1, 2]) await felder.nth(n).selectOption({ label: `Phase ${n + 1}` });
  await passt(anna);
  await bild(anna, "10-op-anlegen");
  await knopf(anna, "Anlegen").click();
  const op = anna.getByRole("complementary", { name: "Operation" });
  await expect(op).toContainText("In Planung");
  await expect(op.locator(".phasenkopf")).toHaveCount(3);
  await expect(op).toContainText("noch keinen Angriffsplan");
  await passt(anna);
  // Beginn von Phase 2 erst einstellen, dann mit dem Finger und mit der Tastatur verschieben
  await op.locator(".phasenkopf").nth(1).click();
  await op.getByLabel("Beginnt").selectOption({ label: "nach Phase 1" });
  await expect(op.locator(".phasenkopf").nth(1)).toContainText("24 Stunden nach Phase 1");
  const beginn = op.getByRole("slider", { name: "Beginn von Phase 2" });
  // Zeigt erst darauf, wenn nichts mehr darüber liegt, auch nicht die feste Kopfzeile
  const { width, height } = (await beginn.boundingBox()) ?? { width: 0, height: 0 };
  await beginn.hover({ position: { x: width * 0.3, y: height / 2 } });
  const r = (await beginn.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await anna.mouse.down();
  await anna.mouse.move(r.x + r.width * 0.6, r.y + r.height / 2, { steps: 5 });
  await anna.mouse.up();
  await expect.poll(async () => Number(await beginn.getAttribute("aria-valuenow"))).toBeGreaterThan(24);
  const gezogen = Number(await beginn.getAttribute("aria-valuenow"));
  await beginn.press("ArrowLeft");
  await expect(beginn).toHaveAttribute("aria-valuenow", String(gezogen - 6));
  await op.locator(".phasenkopf").nth(2).click();
  await op.getByLabel("Beginnt").selectOption({ label: "auf meinen Befehl" });
  await passt(anna);
  await op.locator(".zeitleiste").scrollIntoViewIfNeeded();
  await bild(anna, "10-op-zeit");
  // Luftwaffe, Fernschlag und Flotte dazu: mit Vorschlag, Ziel aus der Liste und Ort von der Karte
  await op.locator(".phasenkopf").nth(0).click();
  const einsatz = anna.getByRole("complementary", { name: "Einsatz" });
  await knopf(anna, "Einsatz hinzufügen").click();
  await expect(einsatz.getByRole("checkbox", { checked: true })).not.toHaveCount(0);
  await zeigt(anna, "Luft");
  await passt(anna);
  await bild(anna, "10-op-einsatz-luft");
  await knopf(anna, "Einplanen").click();
  await expect(op.locator(".einsaetze")).toContainText("Unterstützung für");
  await knopf(anna, "Einsatz hinzufügen").click();
  await einsatz.getByRole("radio", { name: "Fernschlag" }).click();
  await einsatz.locator(".treffer button").first().click();
  await einsatz.getByRole("button", { name: /Angriffsdrohnen.*(mehr|erhöhen)|(mehr|erhöhen).*Angriffsdrohnen/i }).click();
  await einsatz.getByRole("spinbutton").fill("30");
  await passt(anna);
  await bild(anna, "10-op-einsatz-schlag");
  await knopf(anna, "Einplanen").click();
  await expect(op.locator(".einsaetze")).toContainText("10 Angriffsdrohnen");
  await expect(op.locator(".einsaetze")).toContainText("nach 30 Std.");
  await knopf(anna, "Einsatz hinzufügen").click();
  await einsatz.getByRole("radio", { name: "Flotte" }).click();
  await knopf(anna, "Seezone auf der Karte wählen").click();
  await expect(anna.getByRole("status").filter({ hasText: "Tippe auf das Meer" })).toBeVisible();
  await suche(anna, "schwarzes meer");
  await expect(einsatz.getByLabel("Seezone")).toContainText("Schwarzes Meer");
  await passt(anna);
  await knopf(anna, "Einplanen").click();
  await expect(op.locator(".einsaetze > li")).toHaveCount(3);
  // Auf der Zeitleiste verschieben wie eine Armee
  const einschlag = op.getByRole("slider", { name: /^Zeitpunkt: Fernschlag/ });
  await expect(einschlag).toHaveAttribute("aria-valuenow", "30");
  await einschlag.press("ArrowRight");
  await expect(einschlag).toHaveAttribute("aria-valuenow", "36");
  await expect(op.locator(".einsaetze")).toContainText("nach 36 Std.");
  await passt(anna);
  await op.locator(".zeitleiste").scrollIntoViewIfNeeded();
  await bild(anna, "10-op-einsaetze");
  // Vorher durchspielen, den Plan ändern und beide Fassungen vergleichen
  const spielteil = op.locator(".planspiel");
  await knopf(anna, "Operation durchspielen").click();
  await expect(spielteil.getByRole("status")).toContainText("von 12 Durchläufen");
  await expect(knopf(anna, "Noch einmal durchspielen")).toBeVisible({ timeout: 90_000 });
  await expect(spielteil).toContainText("von 12");
  await expect(spielteil).toContainText("Eigene Gefallene");
  await expect(spielteil).not.toContainText("ließ sich nicht rechnen");
  const regler = op.getByRole("slider", { name: "Front nach Tagen" });
  await regler.fill("14");
  await expect(regler).toHaveAttribute("aria-valuetext", "14 Tage");
  await passt(anna);
  await bild(anna, "10-op-planspiel");
  await beginn.press("ArrowRight");
  await op.locator(".einsaetze button").filter({ hasText: "Seeherrschaft" }).click();
  await knopf(anna, "Einsatz streichen").click();
  await knopf(anna, "Ja, Einsatz streichen").click();
  await expect(op.locator(".einsaetze > li")).toHaveCount(2);
  await expect(spielteil).toContainText("Du hast den Plan seitdem geändert");
  await knopf(anna, "Neue Fassung durchspielen").click();
  await expect(knopf(anna, "Noch einmal durchspielen")).toBeVisible({ timeout: 90_000 });
  await expect(spielteil).toContainText("Was du geändert hast");
  await expect(spielteil).toContainText("Phase 2 beginnt");
  await expect(spielteil).toContainText("Ohne Seeherrschaft, Schwarzes Meer");
  await passt(anna);
  await spielteil.locator("table").scrollIntoViewIfNeeded();
  await bild(anna, "10-op-vergleich");
  // Starten: Phase 1 beginnt, Phase 2 wartet. Danach hält nur Phase 1 an.
  await knopf(anna, "Operation starten").click();
  await tempo(anna, 4);
  await expect(op).toContainText("Läuft, Phase 1 von 3", { timeout: 30_000 });
  // Erst wenn eine Spielstunde vergangen ist, greift Phase 1 an
  await expect(op.locator(".phasenkopf").nth(0)).toContainText("Greift an", { timeout: 30_000 });
  await tempo(anna, 0);
  await expect(op.locator(".einsaetze")).toContainText("läuft");
  await knopf(anna, "Phase anhalten").click();
  await expect(op.locator(".phasenkopf").nth(0)).toContainText("Steht");
  await passt(anna);
  await bild(anna, "10-op-laeuft");
  await knopf(anna, "Operation abbrechen").click();
  await knopf(anna, "Ja, Operation abbrechen").click();
  await expect(op).toContainText(/Armeen am Ziel|Beendet|Alle Ziele/);
  await passt(anna);
  await expect(op.locator(".anteile").first()).toContainText("Unterstützung für");
  await bild(anna, "10-op-bilanz");
  await knopf(anna, "Aus der Liste nehmen").click();
  await expect(knopf(anna, "Operation planen")).toBeVisible();
  await knopf(anna, "Schließen").click();
});

test("Gefecht führen: Angriffsweise, Feuer hierher, Vorgaben setzen, Verlauf nachlesen", async () => {
  await tafel(anna, "Heer");
  await anna.locator(".gruppenkopf").first().click();
  const gruppe = anna.getByRole("complementary", { name: "Armeegruppe" });
  // Vorgaben gelten für die Gruppe, eine Armee darf abweichen
  await gruppe.getByLabel("Verlustgrenze").selectOption({ label: "30 %" });
  await gruppe.getByLabel("Ist sie erreicht").selectOption({ label: "Angriff beenden" });
  await expect(gruppe).toContainText("Hat ein Angriff 30 % der Soldaten gekostet, endet er");
  await gruppe.getByLabel("Granatenreserve").selectOption({ label: "10 %" });
  await gruppe.getByRole("heading", { name: "Vorgaben fürs Gefecht" }).scrollIntoViewIfNeeded();
  await passt(anna);
  await bild(anna, "10-vorgaben");
  // Die Angriffsweise gilt für alle Armeen der Gruppe, ohne Wahl entscheidet der General
  await expect(gruppe).toContainText("Der General wählt vor jedem Gefecht");
  await gruppe.getByLabel("So greift sie an").selectOption({ label: "Stoßtrupps" });
  await expect(gruppe).toContainText("Stark gegen ausgebaute Stellungen");
  await gruppe.locator(".armeen button").first().click();
  const armee = anna.getByRole("complementary", { name: "Armee" });
  await expect(armee.getByLabel("So greift sie an").locator("option:checked")).toHaveText("Stoßtrupps");
  await expect(armee.getByLabel("Verlustgrenze").locator("option:checked")).toHaveText("Gruppe: 30 %");
  await armee.getByLabel("Verlustgrenze").selectOption({ label: "50 %" });
  await expect(armee).toContainText("Hat ein Angriff 50 %");
  await knopf(anna, "Zurück").click();
  // Die ganze Gruppe legt ihr Feuer auf eine Stelle, danach wieder vor die eigene Front
  await knopf(anna, "Feuer zusammenziehen").click();
  await expect(anna.getByRole("status").filter({ hasText: "Tippe auf den Gegner" })).toBeVisible();
  await suche(anna, "chișinău");
  const feuer = anna.getByRole("complementary", { name: "Feuer" });
  await expect(feuer).toContainText(/\d+ Geschütze frei/);
  await feuer.getByRole("radio", { name: "12 Std." }).click();
  await passt(anna);
  await bild(anna, "10-feuer");
  await knopf(anna, "Feuer eröffnen").click();
  await expect(feuer).toContainText("hier noch 12 Stunden");
  await knopf(anna, "Feuer einstellen").click();
  await expect(knopf(anna, "Feuer eröffnen")).toBeVisible();
  // Angreifen und ein laufendes Gefecht öffnen. Manche sind schon vorbei, bis die Partie steht, dann zählt das nächste.
  await tafel(anna, "Heer");
  await anna.locator(".gruppenkopf").first().click();
  await knopf(anna, /^Plan ausführen/).click();
  await tafel(anna, "Heer");
  const kampf = anna.locator(".treffer button").filter({ hasText: /Angriff/ });
  await expect(async () => {
    await tempo(anna, 4);
    await expect.poll(() => kampf.count(), { timeout: 30_000, intervals: [50] }).toBeGreaterThan(0);
    await tempo(anna, 0);
    expect(await kampf.count()).toBeGreaterThan(0);
  }).toPass({ timeout: 90_000 });
  await kampf.first().click();
  const gefecht = anna.getByRole("complementary", { name: "Gefecht" });
  await expect(gefecht.getByRole("heading", { name: "Verlauf" })).toBeVisible();
  // Nur hier anders angreifen, dann wieder der General
  const weisen = gefecht.locator(".weisen button");
  await expect(weisen).toHaveCount(4);
  await expect(gefecht.getByRole("button", { name: /^Stoßtrupps/ })).toHaveAttribute("aria-pressed", "true");
  await gefecht.getByRole("button", { name: /^Feuerwalze/ }).click();
  await expect(gefecht.getByRole("button", { name: /^Feuerwalze/ })).toHaveAttribute("aria-pressed", "true");
  await gefecht.getByRole("heading", { name: "Angriffsweise" }).scrollIntoViewIfNeeded();
  await passt(anna);
  await bild(anna, "10-weise");
  await knopf(anna, "Den General entscheiden lassen").click();
  await expect(gefecht.locator('.weisen [aria-pressed="true"]')).toHaveCount(0);
  await passt(anna);
  await bild(anna, "10-gefecht");
  // Die Liste an der Front: vom Zähler in der Leiste hinein, zum Gefecht und zurück
  await knopf(anna, "Schließen").click();
  const zaehler = anna.getByRole("button", { name: /Liste öffnen$/ });
  await zaehler.click();
  const front = anna.getByRole("complementary", { name: "An der Front" });
  const eintrag = front.locator(".gefechtsliste button");
  await expect(front.getByRole("heading", { name: /laufende/ })).toBeVisible();
  await expect(eintrag.first()).toContainText(/(Angriff auf|Abwehr bei) .*gegen etwa/);
  await passt(anna);
  await bild(anna, "10-frontliste");
  if ((anna.viewportSize()?.width ?? 0) >= 900) {
    // Am PC springt eine Taste reihum, die Liste bleibt offen
    await anna.keyboard.press("n");
    await expect(eintrag.first()).toHaveAttribute("aria-pressed", "true");
    await expect(front).toBeVisible();
  } else {
    await eintrag.first().click();
    await expect(front).toHaveCount(0);
  }
  await expect(anna.getByRole("region", { name: "Armeen führen" }).getByRole("toolbar")).toContainText("Verstärken");
  // Danach bleibt das Gefecht mit Ergebnis, Verlusten und Kurve nachlesbar
  await tafel(anna, "Heer");
  const entschieden = anna.locator("section").filter({ has: anna.getByRole("heading", { name: "Zuletzt entschieden" }) });
  await tempo(anna, 4);
  await expect(entschieden.getByRole("button").first()).toBeVisible({ timeout: 60_000 });
  await tempo(anna, 0);
  await entschieden.getByRole("button").first().click();
  await expect(gefecht).toContainText(/genommen|gehalten|kam nicht durch|als wir vorn lagen/);
  await expect(gefecht).toContainText("Eigene Verluste");
  const kurve = gefecht.getByRole("slider", { name: "Verlauf des Gefechts" });
  await expect(kurve).toHaveAttribute("aria-valuetext", /% für uns$/);
  await kurve.press("Home");
  await expect(kurve).toHaveAttribute("aria-valuenow", "0");
  await passt(anna);
  await bild(anna, "10-gefecht-ende");
  // Hat sich die Front bewegt, lässt sich das abspielen
  await knopf(anna, "Schließen").click();
  await knopf(anna, "Karte").click();
  const abspielen = knopf(anna, "Abspielen");
  if (await abspielen.count()) {
    await abspielen.click();
    const rueck = anna.getByRole("region", { name: "Rückblick" });
    await rueck.getByRole("slider", { name: "Zeitpunkt" }).press("Home");
    await expect(rueck.getByRole("slider")).toHaveAttribute("aria-valuetext", "vor 168 Stunden");
    await expect(rueck).toContainText("ausgeblendet");
    await passt(anna);
    await bild(anna, "10-rueckblick");
    await rueck.getByRole("button", { name: "Schließen" }).click();
    await expect(rueck).toHaveCount(0);
  } else await knopf(anna, "Karte").click();
  await tafel(anna, "Heer");
  await anna.locator(".gruppenkopf").first().click();
  const halt = knopf(anna, /^(Angriff|Alle \d+ Angriffe) anhalten$/);
  if (await halt.count()) await halt.click();
  await knopf(anna, "Schließen").click();
  // Der Rückblick auf der Karte reicht bis zu sieben Tage
  await ebene(anna, "Gelände");
  await ebene(anna, "Staaten");
  const woche = anna.getByRole("radio", { name: "7 Tage" });
  if (!(await woche.isVisible())) await knopf(anna, "Karte").click();
  await expect(anna.getByRole("radio", { name: "3 Tage" })).toBeChecked();
  await woche.check();
  await expect(woche).toBeChecked();
  await passt(anna);
  await bild(anna, "10-rueckblick");
  await anna.getByRole("radio", { name: "3 Tage" }).check();
  await anna.keyboard.press("Escape");
});

test("Luftwaffe führen und einen Fernschlag planen", async () => {
  await tafel(anna, "Luft");
  const luft = anna.getByRole("complementary", { name: "Luft" });
  await expect(luft).toContainText("Kampfflugzeuge");
  await zeigt(anna, "Luft");
  await passt(anna);
  await bild(anna, "11-luft");
  // Alle Kampfflugzeuge mit derselben Aufgabe führen: erst ein Auftrag über Moldau, dann ein Umzug
  await luft
    .locator("section")
    .filter({ has: anna.getByRole("heading", { name: "Geschwader" }) })
    .locator(".armeen button")
    .first()
    .click();
  const staffel = anna.getByRole("complementary", { name: "Geschwader" });
  await expect(staffel).toContainText("Auftrag");
  await passt(anna);
  await staffel
    .getByRole("button", { name: /^(Überlegenheit|Unterstützung)$/ })
    .first()
    .click();
  await expect(anna.getByRole("status").filter({ hasText: "Luftzone" })).toBeVisible();
  await suche(anna, "chișinău");
  await expect(staffel).toContainText(/(Überlegenheit|Unterstützung) über/);
  await expect(knopf(anna, "An den Stab")).toBeVisible();
  await bild(anna, "11-geschwader");
  await knopf(anna, "Zurück").click();
  // Eine Zone öffnen und dort ein Geschwader anfordern
  await knopf(anna, "Schließen").click();
  await ebene(anna, "Luft");
  await suche(anna, "chișinău");
  await knopf(anna, "Schließen").click();
  await anna.waitForTimeout(1200);
  const { width: b, height: h } = anna.viewportSize() ?? { width: 0, height: 0 };
  await anna.mouse.click(b / 2 + 40, h / 2 - 60);
  await expect(anna.getByRole("complementary", { name: "Luftzone" })).toContainText("Geschwader schicken");
  await passt(anna);
  await bild(anna, "11-zone");
  // Der Ort bietet einen Fernschlag an, das Lager entscheidet über die Waffen
  await knopf(anna, "Schließen").click();
  await ebene(anna, "Staaten");
  await suche(anna, "chișinău");
  await knopf(anna, "Fernschlag planen").click();
  const schlag = anna.getByRole("complementary", { name: "Fernschlag" });
  await expect(schlag).toContainText("Republik Moldau");
  await schlag.getByLabel(/^Ziel/).selectOption({ label: "Bahn" });
  await expect(schlag).toContainText("schnell geflickt");
  await passt(anna);
  await bild(anna, "11-schlag");
  await knopf(anna, "Schließen").click();
});

test("Flotte zur Blockade schicken", async () => {
  await tafel(anna, "See");
  const see = anna.getByRole("complementary", { name: "See", exact: true });
  await expect(see).toContainText("Seehandel");
  await expect(see).toContainText("Kampfschiffe");
  await zeigt(anna, "See");
  await passt(anna);
  await bild(anna, "11-see");
  await see
    .locator("section")
    .filter({ has: anna.getByRole("heading", { name: "Flotten" }) })
    .locator(".armeen button")
    .first()
    .click();
  const flotte = anna.getByRole("complementary", { name: "Flotte" });
  await expect(flotte).toContainText("Heimathafen");
  await passt(anna);
  await flotte.getByRole("button", { name: "Blockade" }).click();
  await expect(anna.getByRole("status").filter({ hasText: "Tippe auf das Meer" })).toBeVisible();
  await suche(anna, "schwarzes meer");
  await expect(flotte).toContainText(/Blockade/);
  await expect(flotte).toContainText("von dir");
  await expect(knopf(anna, "An den Stab")).toBeVisible();
  await bild(anna, "11-flotte");
  // Das Meer selbst führt zur Seezone mit allem, was dort fährt
  await knopf(anna, "Schließen").click();
  await suche(anna, "schwarzes meer");
  const zone = anna.getByRole("complementary", { name: "Seezone" });
  await expect(zone).toContainText("Unser Handel hier");
  await passt(anna);
  await bild(anna, "11-seezone");
  await knopf(anna, "Schließen").click();
  await ebene(anna, "Staaten");
});

test("Rüstung umstellen und Vorlage anlegen", async () => {
  await tafel(anna, "Rüstung");
  await anna.getByRole("radio", { name: "Wehrpflicht" }).click();
  await expect(anna.getByRole("radio", { name: "Wehrpflicht" })).toHaveAttribute("aria-checked", "true");
  await anna.getByRole("slider", { name: "Granaten" }).fill("40");
  await anna.locator("summary").filter({ hasText: "Luftabwehr" }).click();
  await anna.getByRole("slider", { name: "Abfangraketen weit" }).fill("20");
  await knopf(anna, "Umstellen").click();
  await expect(knopf(anna, "Umstellen")).toHaveCount(0);
  await passt(anna);
  await bild(anna, "11-ruestung");
  await anna.getByRole("radio", { name: "Wirtschaft", exact: true }).click();
  await anna.getByRole("radio", { name: "Total" }).click();
  await expect(anna.getByRole("radio", { name: "Total" })).toHaveAttribute("aria-checked", "true");
  await expect(anna.getByRole("complementary", { name: "Rüstung" })).toContainText("Öl und Treibstoff");
  await passt(anna);
  await bild(anna, "11-wirtschaft");
  await anna.getByRole("radio", { name: "Forschung", exact: true }).click();
  await anna.getByRole("radio", { name: "Mittel" }).click();
  await knopf(anna, "Hier forschen").first().click();
  await expect(anna.getByRole("radio", { name: "Mittel" })).toHaveAttribute("aria-checked", "true");
  await passt(anna);
  await bild(anna, "11-forschung");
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

test("Sanktionen verhängen und Waffen liefern", async () => {
  await suche(anna, "Brasilien");
  await auskunft(anna).getByRole("radio", { name: "Keine Technik" }).click();
  await expect(auskunft(anna).getByRole("radio", { name: "Keine Technik" })).toHaveAttribute("aria-checked", "true");
  await anna.getByRole("combobox", { name: "Waffen liefern" }).selectOption({ index: 1 });
  await anna.getByRole("slider", { name: "Menge" }).press("End");
  await passt(anna);
  await bild(anna, "12-handel");
  await anna.getByRole("button", { name: / liefern$/ }).click();
  await expect(
    anna.getByRole("button", { name: "Menge wählen" }).or(anna.getByRole("combobox", { name: "Waffen liefern" })),
  ).not.toHaveCount(0);
  await tafel(anna, "Außenpolitik");
  await anna.getByRole("radio", { name: "Verträge", exact: true }).click();
  await expect(anna.getByRole("complementary", { name: "Außenpolitik" })).toContainText("Von uns keine Technik für");
  await expect(anna.getByRole("complementary", { name: "Außenpolitik" })).toContainText("Nato");
  await passt(anna);
  await bild(anna, "12-vertraege");
  await anna.getByRole("radio", { name: "Lage", exact: true }).click();
  await tafel(anna, "Rüstung");
  await anna.getByRole("radio", { name: "Wirtschaft", exact: true }).click();
  await expect(anna.getByRole("complementary", { name: "Rüstung" })).toContainText("an Brasilien");
  await knopf(anna, "Schließen").click();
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

test("Besatzung, Friedensvertrag mit Gegenangebot, Allianz", async () => {
  await tafel(anna, "Außenpolitik");
  await anna.getByRole("radio", { name: "Besatzung", exact: true }).click();
  const aussen = anna.getByRole("complementary", { name: "Außenpolitik" });
  await expect(aussen).toContainText("Republik Moldau");
  await expect(aussen).toContainText("Soldaten je 1.000 Einwohner");
  await anna.getByRole("radio", { name: "Selbstverwaltung" }).click();
  await expect(anna.getByRole("radio", { name: "Selbstverwaltung" })).toHaveAttribute("aria-checked", "true");
  await passt(anna);
  await bild(anna, "14-besatzung");
  await knopf(anna, "Schließen").click();

  // Aus der Waffenruhe heraus: Vertrag mit einzelner Region und Reparationen
  await suche(anna, "moldau");
  await knopf(anna, "Friedensvertrag aushandeln").click();
  const vertrag = anna.getByRole("complementary", { name: "Friedensvertrag" });
  await vertrag.getByRole("radio", { name: "Zurückgeben" }).click();
  await expect(vertrag).toContainText("Wir räumen");
  await knopf(anna, "Regionen auf der Karte wählen").click();
  await expect(anna.getByRole("status").filter({ hasText: "Tippe auf Regionen" })).toBeVisible();
  await suche(anna, "iasi");
  await knopf(anna, "Fertig").click();
  await expect(vertrag).toContainText("geht an Republik Moldau");
  await vertrag.getByRole("radiogroup", { name: "Wer liefert" }).getByRole("radio", { name: "Republik Moldau" }).click();
  await vertrag.getByRole("slider", { name: "Anteil der Rüstung" }).fill("15");
  await passt(anna);
  await bild(anna, "14-frieden");
  await knopf(anna, "Vertrag anbieten").click();

  await tafel(ben, "Außenpolitik");
  await knopf(ben, "Bedingungen ansehen").click();
  const angebot = ben.getByRole("complementary", { name: "Friedensvertrag" });
  await expect(angebot).toContainText("15 % seiner Rüstung");
  await passt(ben);
  await bild(ben, "14-friedensangebot");
  await knopf(ben, "Gegenangebot").click();
  await angebot.getByRole("radiogroup", { name: "Wer liefert" }).getByRole("radio", { name: "Niemand" }).click();
  await knopf(ben, "Vertrag anbieten").click();
  await tafel(anna, "Außenpolitik");
  await anna.getByRole("radio", { name: "Lage", exact: true }).click();
  await knopf(anna, "Bedingungen ansehen").click();
  await expect(vertrag).not.toContainText("Rüstung");
  await knopf(anna, "Annehmen").click();
  await anna.getByRole("radio", { name: "Verträge", exact: true }).click();
  await expect(aussen).toContainText("Geschlossene Friedensverträge");

  // Moldau gründet eine Allianz und lädt Rumänien ein. Der Name bleibt Text.
  await tafel(ben, "Außenpolitik");
  await ben.getByRole("radio", { name: "Verträge", exact: true }).click();
  await knopf(ben, "Allianz gründen").click();
  await ben.getByLabel("Name der Allianz").fill("<b>Donaubund</b>");
  await knopf(ben, "Gründen").click();
  const bund = ben.locator("details").filter({ hasText: "<b>Donaubund</b>" });
  await bund.getByRole("combobox", { name: "Einladen" }).selectOption({ label: "Rumänien" });
  await knopf(ben, "Einladung schicken").click();
  await passt(ben);
  await bild(ben, "14-allianz");
  await anna.getByRole("radio", { name: "Lage", exact: true }).click();
  await knopf(anna, "Annehmen").click();
  // Abgestimmt wird in der Spielzeit, und die läuft nur, wenn beide wollen
  const stunde = async () => (await anna.locator(".uhr").textContent())?.match(/\d\d:\d\d/)?.[0];
  const vorher = await stunde();
  expect(vorher).toBeTruthy();
  await anna.getByRole("radio", { name: /^Stufe 4/ }).dispatchEvent("click");
  await tempo(ben, 4);
  // Gezählt wird in der nächsten Spielstunde. Wer vorher anhält, wartet vergeblich.
  await expect.poll(stunde).not.toBe(vorher);
  await anna.getByRole("radio", { name: "Verträge", exact: true }).click();
  await expect(anna.locator("details").filter({ hasText: "<b>Donaubund</b>" })).toContainText("wir und 1");
  await tempo(anna, 0);
  await knopf(anna, "Schließen").click();
});

test("Verbündete planen eine gemeinsame Operation", async () => {
  // Beide Mitglieder des Donaubunds erklären demselben Gegner den Krieg
  for (const p of [anna, ben]) {
    await suche(p, "ukraine");
    await knopf(p, "Krieg erklären").click();
    await knopf(p, "Ja, Ultimatum stellen").click();
    await expect(auskunft(p)).toContainText("Unser Ultimatum läuft");
  }
  // Die Zeit läuft erst, wenn beide wollen
  await ben.getByRole("radio", { name: /^Stufe 4/ }).dispatchEvent("click");
  await tempo(anna, 4);
  for (const p of [anna, ben]) await expect(auskunft(p)).toContainText("Wir sind im Krieg.", { timeout: 60_000 });
  await tempo(anna, 0);

  await tafel(anna, "Heer");
  await knopf(anna, "Operation planen").click();
  await anna.getByLabel("Name der Operation").fill("<b>Dnister</b>");
  await anna.locator(".zuteilung label").filter({ hasNotText: ", alle" }).locator("select").first().selectOption({ label: "Phase 1" });
  await knopf(anna, "Anlegen").click();
  const fuehrt = anna.getByRole("complementary", { name: "Operation" });
  const zeile = fuehrt.locator(".liste li").filter({ hasText: "Republik Moldau" });
  await zeile.getByRole("button", { name: "Einladen" }).click();
  await expect(zeile).toContainText("Eingeladen");
  await passt(anna);
  await bild(anna, "14-op-einladen");

  // Ben sieht die Einladung als Vorschlag und diese eine Operation, führen darf er nur eigene Armeen
  await tafel(ben, "Heer");
  const rat = ben.locator(".stab li[data-anlass=einladung]");
  await expect(rat).toContainText("Rumänien lädt zur Operation <b>Dnister</b> ein");
  await rat.getByRole("button", { name: "Ansehen" }).click();
  const gast = ben.getByRole("complementary", { name: "Operation" });
  await expect(gast).toContainText("Rumänien lädt euch ein");
  await expect(knopf(ben, "Operation starten")).toHaveCount(0);
  await passt(ben);
  await bild(ben, "14-op-einladung");
  await knopf(ben, "Mitmachen").click();
  await expect(gast).toContainText("Rumänien führt und gibt den Start");
  await expect(zeile).toContainText("Macht mit");
  await knopf(ben, "Eigene Armeen zuordnen").click();
  await ben.locator(".zuteilung select").last().selectOption({ label: "Phase 1" });
  await knopf(ben, "Fertig").click();
  await gast.locator(".phasenkopf").first().click();
  await expect(gast.locator(".phase .armeen li")).toHaveCount(2);
  await fuehrt.locator(".phasenkopf").first().click();
  await expect(fuehrt.locator(".phase .armeen li")).toHaveCount(2);
  await expect(fuehrt.locator(".zeitleiste")).toContainText("(Republik Moldau)");
  await passt(ben);
  await bild(ben, "14-op-dabei");
  await passt(anna);
  await bild(anna, "14-op-gemeinsam");
  // Aussteigen: Auf beiden Seiten ist sofort Schluss mit dem Einblick
  await knopf(ben, "Aussteigen").click();
  await knopf(ben, "Ja, aussteigen").click();
  await expect(fuehrt.locator(".phase .armeen li")).toHaveCount(1);
  await expect(ben.locator(".operationen")).toHaveCount(0);
  await knopf(anna, "Operation auflösen").click();
  await knopf(anna, "Ja, Operation auflösen").click();
  await expect(knopf(anna, "Operation planen")).toBeVisible();
  await knopf(anna, "Schließen").click();
  await ben.keyboard.press("Escape");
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

test("Netz aufbauen, atomar drohen und zurücknehmen", async () => {
  await suche(ben, "russland");
  await knopf(ben, "Hierher wechseln").click();
  await expect(ben.locator(".mein")).toHaveText("Russland");
  await suche(ben, "rumänien");
  await knopf(ben, "Netz aufbauen").click();
  await expect(auskunft(ben)).toContainText("Unser Netz dort");
  await knopf(ben, "Warnung aussprechen").click();
  await expect(auskunft(ben)).toContainText("Alle Staaten erfahren davon");
  await passt(ben);
  await bild(ben, "16-drohen");
  await knopf(ben, "Ja, Warnung").click();
  await expect(knopf(ben, "Eine Stufe zurück")).toBeVisible();
  await expect(knopf(ben, "Atomwaffe einsetzen")).toHaveCount(0);

  // Anna sieht die Warnung sofort und kommt von dort zur Leiter
  await expect(anna.locator(".warnband")).toContainText("Warnung von Russland");
  await knopf(anna, "Ansehen").click();
  const aussen = anna.getByRole("complementary", { name: "Außenpolitik" });
  await expect(aussen).toContainText("Atomare Drohungen");
  await expect(anna.getByRole("radio", { name: "Dienste", exact: true })).toHaveAttribute("aria-checked", "true");
  await passt(anna);
  await bild(anna, "16-drohung");
  await knopf(ben, "Eine Stufe zurück").click();
  await expect(anna.locator(".warnband")).toHaveCount(0);

  await tafel(ben, "Außenpolitik");
  await ben.getByRole("radio", { name: "Dienste", exact: true }).click();
  const dienste = ben.getByRole("complementary", { name: "Außenpolitik" });
  await expect(dienste).toContainText("4.400 Sprengköpfe");
  await dienste.locator("summary").filter({ hasText: "Ukraine" }).click();
  await expect(dienste).toContainText("Entdeckung im nächsten Monat");
  await passt(ben);
  await bild(ben, "16-dienste");
  await knopf(anna, "Schließen").click();
});

test("Daneben läuft eine Dauerwelt", async () => {
  await knopf(anna, "Einstellungen").click();
  await knopf(anna, "Zu meinen Partien").click();
  await expect(anna.locator(".partien li")).toHaveCount(1);
  await knopf(anna, "Neue Partie").click();
  await anna.getByRole("radio", { name: /Dauerwelt/ }).check({ force: true });
  await anna.getByRole("switch", { name: "Mit Atomwaffen" }).click();
  await expect(anna.locator(".atomwahl")).toContainText("Niemand kann damit drohen");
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

test("Landung vom Meer planen", async () => {
  // In der angehaltenen Dauerwelt mit einem Staat, der Landungsschiffe hat
  await knopf(anna, "Einstellungen").click();
  await knopf(anna, "Zu meinen Partien").click();
  await anna.locator(".partien button").filter({ hasText: "Nebenher" }).click();
  await bereit(anna);
  await suche(anna, "türkei");
  await knopf(anna, "Diesen Staat führen").click();
  await expect(anna.locator(".mein")).toHaveText("Türkei");
  // Diese Partie läuft ohne Atomwaffen, Geheimdienste gibt es trotzdem
  await suche(anna, "russland");
  await expect(knopf(anna, "Netz aufbauen")).toBeVisible();
  await expect(auskunft(anna).getByRole("heading", { name: "Atomwaffen" })).toHaveCount(0);
  await suche(anna, "georgien");
  await knopf(anna, "Krieg erklären").click();
  await knopf(anna, "Ja, Ultimatum stellen").click();
  await expect(auskunft(anna)).toContainText("Unser Ultimatum läuft");
  await tafel(anna, "Heer");
  await anna.locator(".armeen button").first().click();
  await knopf(anna, /^(Landung planen|Angriff planen)$/).click();
  const plan = anna.getByRole("complementary", { name: "Angriffsplan" });
  await expect(plan).toContainText("Landung vom Meer");
  await passt(anna);
  await plan.locator(".treffer button").first().click();
  await expect(anna.locator(".zielkarte")).toContainText("Fahrt ab");
  await passt(anna);
  await bild(anna, "18-landeziel");
  await knopf(anna, "Hier landen").click();
  await expect(plan).toContainText("Landung und Etappen");
  await expect(plan.locator(".etappen li")).toHaveCount(1);
  await passt(anna);
  await bild(anna, "18-landeplan");
  await knopf(anna, "Landung streichen").click();
  await expect(plan).toContainText("vom Meer aus landet");
});

test("keine Fehler in der Konsole", () => {
  expect(probleme).toEqual([]);
});
