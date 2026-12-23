import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { StatusAntwort } from "../../src/shared/nachrichten.ts";
import { cookieAus, gruende, holen, innen, lade, post, register, URL_, verbinde } from "./hilfe.ts";

let chefin = "";
let anna = "";
let einladung = "";
let partie = "";
const status = async (cookie: string) => (await (await holen("status", { headers: { cookie } })).json()) as StatusAntwort;

beforeAll(async () => {
  expect(await status("")).toMatchObject({ eingerichtet: false, konto: null, partien: [] });
  expect((await post("konto", { schluessel: "falsch", name: "Chefin" })).status).toBe(400);
  ({ cookie: chefin, partie, einladung } = await gruende("Chefin"));
  anna = await lade(einladung, "Anna");
});

describe("Zugang", () => {
  it("lehnt fremde Herkunft, fehlende Anmeldung und falsche Codes ab", async () => {
    const ws = (kopf: Record<string, string>, p = partie) => holen(`p/${p}/ws`, { headers: { upgrade: "websocket", ...kopf } });
    expect((await ws({ origin: "https://boese.test", cookie: anna })).status).toBe(403);
    expect((await ws({ cookie: anna })).status).toBe(403);
    expect((await ws({ origin: URL_ })).status).toBe(401);
    expect((await ws({ origin: URL_, cookie: `__Host-sitzung=${"A".repeat(43)}` })).status).toBe(401);
    expect((await post("beitreten", { code: "FALSCH", name: "Eve" })).status).toBe(400);
    expect((await post("beitreten", { code: "", name: "Eve" })).status).toBe(400);
    expect((await post("beitreten", { code: einladung, name: "Eve" }, "", { origin: "https://boese.test" })).status).toBe(403);
    expect((await post("beitreten", { code: einladung, name: "anna" })).status).toBe(400);
    expect((await post("beitreten", { code: einladung })).status).toBe(400);
    expect((await post("partie", { name: "Ohne Konto", art: "dauerwelt" })).status).toBe(401);
  });
  it("bremst Rateversuche", async () => {
    const r = [];
    for (let i = 0; i < 25; i++)
      r.push((await post("beitreten", { code: "FALSCH", name: "Eve" }, "", { "cf-connecting-ip": "9.9.9.9" })).status);
    expect(r.at(-1)).toBe(429);
  });
  it("speichert Sitzungen nur als Hash und setzt ein sicheres Cookie", async () => {
    const r = await post("beitreten", { code: einladung, name: "Kai" });
    const kopf = r.headers.get("set-cookie") ?? "";
    for (const x of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(kopf).toContain(x);
    const wert = cookieAus(r).split("=")[1] as string;
    const alles = await runInDurableObject(register(), (_, s) => JSON.stringify(s.storage.sql.exec("SELECT * FROM sitzungen").toArray()));
    expect(alles).not.toContain(wert);
  });
  it("Gerätewechsel: Code gilt genau einmal", async () => {
    const { code } = (await (await post("geraetecode", {}, anna)).json()) as { code: string };
    const neu = await post("geraet", { code });
    expect(neu.status).toBe(200);
    expect(await status(cookieAus(neu))).toMatchObject({ konto: { name: "Anna" }, partien: [{ id: partie, leitung: false }] });
    expect((await post("geraet", { code })).status).toBe(400);
  });
  it("Verwaltung ist nur für die Spielleitung", async () => {
    const a = `p/${partie}/admin`;
    expect((await holen(a, { headers: { cookie: anna } })).status).toBe(403);
    expect((await holen(`${a}/sicherung`, { headers: { cookie: anna } })).status).toBe(403);
    expect((await post(a, { typ: "loeschen" }, anna)).status).toBe(403);
    // Selbst gesetzte Kopfzeilen täuschen keine andere Person vor
    const konto = await innen(partie, (_, s) => s.storage.sql.exec<{ konto: string }>("SELECT konto FROM leute").toArray()[0]?.konto);
    for (const k of await innen(partie, (_, s) => s.storage.sql.exec<{ konto: string }>("SELECT konto FROM leute").toArray()))
      expect((await holen(a, { headers: { cookie: anna, "x-konto": k.konto } })).status).toBe(403);
    expect(konto).toBeTruthy();
    expect((await holen(a, { headers: { cookie: chefin } })).status).toBe(200);
  });
});

describe("Mehrere Partien", () => {
  it("ein Konto spielt in mehreren Partien, Fremde kommen in keine hinein", async () => {
    const ben = await gruende("Ben", "spielabend");
    expect((await holen(`p/${ben.partie}/ws`, { headers: { upgrade: "websocket", origin: URL_, cookie: anna } })).status).toBe(403);
    // Anna hat schon ein Konto und braucht keinen Namen
    expect((await post("beitreten", { code: ben.einladung }, anna)).status).toBe(200);
    expect((await post("beitreten", { code: ben.einladung }, anna)).status).toBe(200);
    expect((await status(anna)).partien.map((p) => p.art).sort()).toEqual(["dauerwelt", "spielabend"]);
    const d = await verbinde(ben.partie, anna);
    d.ws.close();
    // Verlassen, danach ist die Tür zu
    expect((await post(`p/${ben.partie}/verlassen`, {}, ben.cookie)).status).toBe(400);
    expect((await post(`p/${ben.partie}/verlassen`, {}, anna)).status).toBe(200);
    expect((await status(anna)).partien.length).toBe(1);
    expect((await holen(`p/${ben.partie}/ws`, { headers: { upgrade: "websocket", origin: URL_, cookie: anna } })).status).toBe(403);
    // Neuer Einladungslink macht den alten ungültig
    expect((await post(`p/${ben.partie}/admin`, { typ: "einladungNeu" }, ben.cookie)).status).toBe(200);
    expect((await post("beitreten", { code: ben.einladung }, anna)).status).toBe(400);
    // Löschen räumt überall auf
    expect((await post(`p/${ben.partie}/admin`, { typ: "loeschen" }, ben.cookie)).status).toBe(200);
    expect((await status(ben.cookie)).partien).toEqual([]);
    expect((await holen(`p/${ben.partie}/admin`, { headers: { cookie: ben.cookie } })).status).toBe(403);
  });
  it("begrenzt, wie viele Partien eine Person anlegt", async () => {
    const { cookie } = await gruende("Vielspieler");
    for (let i = 0; i < 2; i++) expect((await post("partie", { name: `Nr. ${i}`, art: "dauerwelt" }, cookie)).status).toBe(200);
    const r = await post("partie", { name: "Zu viel", art: "dauerwelt" }, cookie);
    expect(r.status).toBe(400);
    expect(await r.text()).toContain("leitest schon 3");
  });
  it("Abmelden beendet Sitzung und Verbindungen", async () => {
    const c = await lade(einladung, "Gast");
    const d = await verbinde(partie, c);
    const zu = new Promise<number>((ok) => d.ws.addEventListener("close", (e) => ok(e.code)));
    expect((await post("abmelden", {}, c)).status).toBe(200);
    expect(await zu).toBe(4001);
    expect((await status(c)).konto).toBeNull();
  });
});
