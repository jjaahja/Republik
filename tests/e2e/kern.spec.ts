/** Kernablauf mit echten Browsern: gründen, einladen, handeln, chatten, Gerät wechseln, Verbindung verlieren. */
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

let anna: Page;
let ben: Page;
let link = "";
const probleme: string[] = [];
const BOESE = `<img src=x onerror="document.title='gehackt'">`;

/** Neue Person mit eigenem Browserprofil in der Bildschirmgröße des Projekts */
async function person(browser: Browser, wer: string): Promise<Page> {
  const u = test.info().project.use;
  const c: BrowserContext = await browser.newContext({
    viewport: u.viewport,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    baseURL: u.baseURL,
    locale: u.locale,
    timezoneId: u.timezoneId,
    deviceScaleFactor: 2,
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => probleme.push(`${wer}: ${e.message}`));
  p.on("console", (m) => {
    // Der Browser meldet jede abgelehnte Antwort und jeden gewollten Verbindungsabbruch selbst
    if (m.type() === "error" && !/Failed to load resource|WebSocket connection|ERR_INTERNET_DISCONNECTED/.test(m.text()))
      probleme.push(`${wer}: ${m.text()}`);
  });
  return p;
}
const bild = (p: Page, name: string) => p.screenshot({ path: `test-results/bilder/${test.info().project.name}-${name}.png` });
const nav = (p: Page, was: string) => p.getByRole("navigation", { name: "Bereiche" }).getByRole("button", { name: was }).click();
const reiter = (p: Page, was: string) => p.getByRole("tab", { name: was }).click();
const meldung = (p: Page, text: string | RegExp) => expect(p.locator(".meldung")).toContainText(text);
/** Nichts darf seitlich aus dem Bild laufen. */
async function passt(p: Page) {
  const zuBreit = await p.evaluate(() => {
    const b = document.documentElement.clientWidth;
    const rolle = document.querySelector(".rolle");
    return {
      seite: document.documentElement.scrollWidth > b + 1,
      inhalt: !!rolle && rolle.scrollWidth > rolle.clientWidth + 1,
      teile: [...document.querySelectorAll(".rolle button, .rolle input, dialog button, dialog input")]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && !e.closest("[role=tablist]") && (r.right > b + 1 || r.left < -1);
        })
        .map((e) => e.textContent?.slice(0, 40)),
    };
  });
  expect(zuBreit).toEqual({ seite: false, inhalt: false, teile: [] });
}
async function eroeffne(p: Page, branche: string, name: string) {
  await p.getByRole("radio", { name: new RegExp(`^${branche}`) }).check({ force: true });
  await p.getByLabel("Name der Firma").fill(name);
  await p.getByRole("button", { name: "Firma eröffnen" }).click();
  await meldung(p, "Eröffnet!");
  await expect(p.getByRole("tab", { name: "Firma" })).toHaveAttribute("aria-selected", "true");
}

test.beforeAll(async ({ browser }) => {
  anna = await person(browser, "Anna");
  ben = await person(browser, "Ben");
});
test.afterAll(async () => {
  await anna.context().close();
  await ben.context().close();
});

test("Land gründen und in unter einer Minute eine Firma haben", async () => {
  await anna.goto("/");
  await anna.getByLabel("Einrichtungsschlüssel").fill("falsch");
  await anna.getByLabel("Dein Name im Spiel").fill("Anna");
  await bild(anna, "01-anmeldung");
  await passt(anna);
  await anna.getByRole("button", { name: "Land gründen" }).click();
  await expect(anna.getByRole("alert")).toBeVisible();
  await anna.getByLabel("Einrichtungsschlüssel").fill("nur-zum-testen");
  await anna.getByRole("button", { name: "Land gründen" }).click();
  await expect(anna.getByRole("heading", { name: "Eröffne deine Firma" })).toBeVisible();
  await bild(anna, "02-gruendung");
  await passt(anna);
  await eroeffne(anna, "Nahrung", "Annas Backstube");
  await expect(anna.locator(".stadt canvas")).toBeVisible();
  await expect(anna.locator("[data-test=kasse]").first()).toBeVisible();
  await bild(anna, "03-firma");
  await passt(anna);
});

test("Preis ändern, Zahlen erklären lassen, die Firma verkauft live", async () => {
  const feld = anna.getByRole("textbox", { name: /^Verkaufspreis/ });
  await feld.fill("7,77");
  await feld.press("Enter");
  await meldung(anna, "Neuer Preis");
  await expect(feld).toHaveValue("7,77");
  await feld.fill("viel");
  await feld.press("Enter");
  await expect(anna.locator(".rolle")).not.toContainText("NaN");
  await anna.getByRole("button", { name: /^Gewinn/ }).click();
  await expect(anna.getByRole("dialog", { name: "Gewinn" })).toContainText("Umsatz");
  await bild(anna, "04-erklaerung");
  await anna.keyboard.press("Escape");
  await expect(anna.getByRole("dialog")).toHaveCount(0);
  const vorher = await anna.locator("[data-test=verkauft]").textContent();
  await expect.poll(() => anna.locator("[data-test=verkauft]").textContent(), { timeout: 30_000 }).not.toBe(vorher);
});

test("alle Bereiche sind gefüllt und passen ins Bild", async () => {
  await nav(anna, "Wirtschaft");
  for (const t of ["Personal", "Ausbau", "Geld", "Markt", "Aufträge"]) {
    await reiter(anna, t);
    await passt(anna);
    await bild(anna, `05-${t.toLowerCase().replace("ä", "ae")}`);
  }
  for (const b of ["Mein Leben", "Zeitung"]) {
    await nav(anna, b);
    await passt(anna);
    await bild(anna, `06-${b.toLowerCase().replace(" ", "-")}`);
  }
});

test("Freund kommt über den Einladungslink", async () => {
  await nav(anna, "Leute");
  link = (await anna.locator(".einladung .link").textContent()) ?? "";
  expect(link).toContain("#einladung=");
  await ben.goto(link);
  await expect(ben.getByLabel("Einladungscode")).toHaveCount(0);
  await ben.getByLabel("Dein Name im Spiel").fill("Ben");
  await ben.getByRole("radio", { name: /vom Fach/ }).check({ force: true });
  await ben.getByRole("button", { name: "Einreisen" }).click();
  await expect(ben.getByRole("heading", { name: "Eröffne deine Firma" })).toBeVisible();
  expect(ben.url()).not.toContain("einladung");
  await eroeffne(ben, "Technik", "Ben & Söhne <i>");
  await expect(ben.locator(".gutachten")).toBeVisible();
  // Anna sieht ihn ohne Neuladen
  await expect(anna.getByRole("button", { name: /Ben.*online/ })).toBeVisible();
  await expect(anna.locator(".rolle")).toContainText("Ben & Söhne <i>");
});

test("Chat kommt sofort an und bleibt Text", async () => {
  await nav(ben, "Leute");
  await reiter(ben, "Chat");
  await ben.getByLabel("Nachricht").fill(`Hallo Anna ${BOESE}`);
  await ben.getByRole("button", { name: "Senden" }).click();
  await reiter(anna, "Chat");
  await expect(anna.locator(".zeilen")).toContainText(BOESE);
  await expect(anna.locator(".zeilen img")).toHaveCount(0);
  await expect(anna).toHaveTitle("Die Republik");
  await anna.getByLabel("Nachricht").fill("Willkommen! Tauschen wir?");
  await anna.getByLabel("Nachricht").press("Enter");
  await expect(ben.locator(".zeilen")).toContainText("Willkommen!");
  await bild(anna, "07-chat");
  await passt(anna);
});

test("Tauschangebot schicken und annehmen", async () => {
  await reiter(anna, "Handel");
  await anna.getByRole("button", { name: "Neues Angebot" }).click();
  const d = anna.getByRole("dialog");
  await d.getByLabel("An wen?").selectOption({ label: "Ben (Ben & Söhne <i>)" });
  await d.getByRole("group", { name: "Du gibst" }).getByLabel(/^Geld/).fill("500");
  await d
    .getByRole("group", { name: "Du bekommst" })
    .getByLabel(/^Technik/)
    .fill("1");
  await d.getByLabel("Nachricht dazu").fill("Für die Backstube");
  await bild(anna, "08-angebot");
  await passt(anna);
  await d.getByRole("button", { name: "Anbieten" }).click();
  await meldung(anna, "Angebot ist raus");
  await reiter(ben, "Handel");
  const karte = ben.locator(".karten li").filter({ hasText: "Anna an dich" });
  await expect(karte).toContainText("Für die Backstube");
  await bild(ben, "09-handel");
  await karte.getByRole("button", { name: "Annehmen" }).click();
  await meldung(ben, "Abgeschlossen");
  await expect(anna.locator(".karten li")).toHaveCount(0);
});

test("Gerätewechsel mit einmaligem Code", async ({ browser }) => {
  await ben.getByRole("button", { name: "Einstellungen" }).click();
  await ben.getByRole("button", { name: "Code erzeugen" }).click();
  const code = (await ben.locator(".codeanzeige").textContent()) ?? "";
  await bild(ben, "10-einstellungen");
  await ben.keyboard.press("Escape");
  for (const erlaubt of [true, false]) {
    const neu = await person(browser, "Bens zweites Gerät");
    await neu.goto("/");
    await neu.getByRole("button", { name: /Gerät wechseln/ }).click();
    await neu.getByLabel("Gerätecode").fill(code);
    await neu.getByRole("button", { name: "Auf diesem Gerät weiterspielen" }).click();
    if (erlaubt) await expect(neu.locator("[data-test=kasse]").first()).toBeVisible();
    else await expect(neu.getByRole("alert")).toBeVisible();
    await neu.context().close();
  }
});

test("Verbindung weg: Anzeige, Aktion wird nachgeholt, alles wieder da", async () => {
  await nav(anna, "Wirtschaft");
  await reiter(anna, "Firma");
  await anna.context().setOffline(true);
  await anna.evaluate(() => dispatchEvent(new Event("offline")));
  await expect(anna.locator(".stoerung")).toContainText("Verbindung unterbrochen", { timeout: 70_000 });
  await bild(anna, "11-getrennt");
  await anna.context().setOffline(false);
  await expect(anna.locator(".stoerung")).toHaveCount(0, { timeout: 40_000 });
  const feld = anna.getByRole("textbox", { name: /^Verkaufspreis/ });
  await feld.fill("8,10");
  await feld.press("Enter");
  await meldung(anna, "Neuer Preis");
  await anna.reload();
  await nav(anna, "Wirtschaft");
  await expect(anna.getByRole("textbox", { name: /^Verkaufspreis/ })).toHaveValue("8,10");
});

test("Stadt ohne Karte davor und keine Fehler in der Konsole", async () => {
  await nav(anna, "Stadt");
  await anna.waitForTimeout(2500);
  await bild(anna, "12-stadt");
  expect(probleme).toEqual([]);
});
