/**
 * Durable Object „Welt“: genau eines pro Welt.
 *
 * Speichern: Pro Tick eine Zeile mit dem ganzen Zustand. Dazwischen steht jede Aktion im Journal.
 * Beim Aufwachen wird der letzte Zustand geladen und das Journal mit denselben Zeitpunkten nachgespielt.
 * Der Zustand darf deshalb nur an drei Stellen weiterlaufen: bei einer Aktion (Journal),
 * bei einem Tick (Zustand wird gespeichert) und genau bei einem Termin (ergibt sich beim Nachspielen von selbst).
 */
import { DurableObject } from "cloudflare:workers";
import * as v from "valibot";
import { spiel } from "../../spiel.config.ts";
import { beitrittSchema, eingangSchema, nameSchema } from "../shared/aktionen.ts";
import type { AdminStatus, Ausgang, ChatZeile, ServerStand, StatusAntwort } from "../shared/nachrichten.ts";
import {
  type Aktion,
  type Ansicht,
  erstelleSim,
  migriere,
  pruefeBilanz,
  Spielfehler,
  type SystemAktion,
  type Zustand,
} from "../sim/index.ts";
import { Bremse, geheimnis, gleich, hash, lesbarerCode } from "./sicherheit.ts";

declare const __BAU__: string;
const BAU = __BAU__;
const COOKIE = "__Host-sitzung";
const ZEILENLIMIT = 100_000;
const SEKUNDE = 1000;
const SENDEPAUSE = SEKUNDE / spiel.grenzen.sendenProSekunde;

/** Ein Journaleintrag: Spieleraktion oder Verwaltungsaktion. */
type Eintrag = { id: string; spieler: string; aktion: Aktion } | { system: SystemAktion };
interface Anhang {
  spieler: string;
  sitzung: string;
}

const antwort = (daten: unknown, status = 200, kopf: Record<string, string> = {}) =>
  new Response(JSON.stringify(daten), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...kopf },
  });

export class Welt extends DurableObject<Env> {
  private sim = erstelleSim(spiel);
  private z: Zustand | null = null;
  private gesendet = new WeakMap<WebSocket, Map<string, string>>();
  private sendeTimer: ReturnType<typeof setTimeout> | null = null;
  private letzteSendung = 0;
  private aktionsBremse = new Bremse(spiel.grenzen.aktionenStoss, spiel.grenzen.aktionenProSekunde);
  private chatBremse = new Bremse(6, 0.4);
  private zugangsBremse = new Bremse(20, 0.2);
  private letzterFehler: string | null = null;
  private zeilen = { tag: "", n: 0 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.datenbankAnlegen();
      this.laden();
      if (this.z && (await this.ctx.storage.getAlarm()) === null) await this.weckerStellen();
    });
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  // ---------- Speicher ----------

  private sql<T extends Record<string, SqlStorageValue>>(text: string, ...werte: SqlStorageValue[]): T[] {
    const c = this.ctx.storage.sql.exec<T>(text, ...werte);
    const r = c.toArray();
    this.zaehle(c.rowsWritten);
    return r;
  }
  private zaehle(n: number) {
    const tag = new Date().toISOString().slice(0, 10);
    if (tag !== this.zeilen.tag) this.zeilen = { tag, n: 0 };
    this.zeilen.n += n;
  }
  private datenbankAnlegen() {
    this.sql("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, w TEXT NOT NULL) WITHOUT ROWID");
    const version = Number(this.meta("db") ?? 0);
    // Jeder Schritt läuft genau einmal. Neue Schritte nur hinten anfügen.
    const schritte = [
      () => {
        this.sql("CREATE TABLE zustand (id INTEGER PRIMARY KEY CHECK (id = 1), daten TEXT NOT NULL, verbrauch TEXT NOT NULL)");
        this.sql("CREATE TABLE journal (seq INTEGER PRIMARY KEY, zeit INTEGER NOT NULL, eintrag TEXT NOT NULL)");
        this.sql("CREATE TABLE sitzungen (hash TEXT PRIMARY KEY, spieler TEXT NOT NULL, seit INTEGER NOT NULL) WITHOUT ROWID");
        this.sql("CREATE TABLE geraetecodes (hash TEXT PRIMARY KEY, spieler TEXT NOT NULL, bis INTEGER NOT NULL) WITHOUT ROWID");
        this.sql(
          "CREATE TABLE chat (id INTEGER PRIMARY KEY, zeit INTEGER NOT NULL, von TEXT NOT NULL, name TEXT NOT NULL, an TEXT, text TEXT NOT NULL)",
        );
        this.sql("CREATE TABLE sicherungen (tag TEXT PRIMARY KEY, daten TEXT NOT NULL) WITHOUT ROWID");
      },
    ];
    if (version < schritte.length)
      this.ctx.storage.transactionSync(() => {
        for (const s of schritte.slice(version)) s();
        this.meta("db", String(schritte.length));
      });
  }
  private meta(k: string, w?: string | null): string | null {
    if (w === undefined) return this.sql<{ w: string }>("SELECT w FROM meta WHERE k = ?", k)[0]?.w ?? null;
    if (w === null) this.sql("DELETE FROM meta WHERE k = ?", k);
    else this.sql("INSERT INTO meta (k, w) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET w = excluded.w", k, w);
    return w;
  }

  /** Lädt den letzten Zustand und spielt das Journal nach. */
  private laden() {
    const zeile = this.sql<{ daten: string; verbrauch: string }>("SELECT daten, verbrauch FROM zustand WHERE id = 1")[0];
    if (!zeile) {
      this.z = null;
      return;
    }
    const verbrauch = JSON.parse(zeile.verbrauch) as { tag: string; n: number };
    if (this.zeilen.tag === verbrauch.tag) this.zeilen.n = Math.max(this.zeilen.n, verbrauch.n);
    const z = migriere(JSON.parse(zeile.daten));
    for (const j of this.sql<{ zeit: number; eintrag: string }>("SELECT zeit, eintrag FROM journal ORDER BY seq")) {
      this.sim.tick(z, j.zeit - z.jetzt);
      this.wendeAn(z, JSON.parse(j.eintrag) as Eintrag);
    }
    this.z = z;
  }
  /** Führt einen Eintrag aus, jede Aktions-ID nur einmal. */
  private wendeAn(z: Zustand, e: Eintrag): string | undefined {
    if ("system" in e) return this.sim.applySystem(z, e.system);
    const s = z.spieler[e.spieler];
    const r = this.sim.applyAction(z, e.spieler, e.aktion);
    if (s) {
      s.aktionen.push(e.id);
      if (s.aktionen.length > 60) s.aktionen.shift();
    }
    return r;
  }
  private zustandSpeichern() {
    const z = this.z;
    if (!z) return;
    this.ctx.storage.transactionSync(() => {
      this.sql("DELETE FROM journal");
      this.sql(
        "INSERT INTO zustand (id, daten, verbrauch) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET daten = excluded.daten, verbrauch = excluded.verbrauch",
        JSON.stringify(z),
        JSON.stringify(this.zeilen),
      );
    });
  }
  /** Nach einem unerwarteten Fehler zählt nur, was gespeichert ist. */
  private verwerfen(fehler: unknown) {
    this.letzterFehler = `${new Date().toISOString()} ${fehler instanceof Error ? (fehler.stack ?? fehler.message) : String(fehler)}`.slice(
      0,
      2000,
    );
    console.error(this.letzterFehler);
    this.laden();
  }

  // ---------- Zeit ----------

  private get versatz() {
    return Number(this.meta("versatz") ?? 0);
  }
  private get pausiertSeit(): number | null {
    const p = this.meta("pausiert");
    return p === null ? null : Number(p);
  }
  private spielzeit(): number {
    return (this.pausiertSeit ?? Date.now()) - this.versatz;
  }
  private onlineSpieler(): Set<string> {
    const s = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) if (ws.readyState === 1) s.add((ws.deserializeAttachment() as Anhang).spieler);
    return s;
  }
  private rueckstand(): number {
    if (!this.z) return 0;
    const d = this.spielzeit() - this.z.naechsterTick;
    return d < 0 ? 0 : Math.floor(d / (spiel.zeit.tickMinuten * 60_000)) + 1;
  }
  /** Rechnet fällige Ticks, höchstens ein Paket. Danach ist gespeichert. */
  private ticksNachholen(): number {
    const z = this.z;
    if (!z) return 0;
    const offen = this.rueckstand();
    const n = Math.min(offen, spiel.zeit.nachholTicksProPaket);
    if (!n) return 0;
    const online = this.onlineSpieler();
    for (let i = 0; i < n; i++) this.sim.tick(z, z.naechsterTick - z.jetzt, online);
    const bilanz = pruefeBilanz(z);
    if (bilanz.length) throw new Error(`Geldbilanz verletzt: ${bilanz.join("; ")}`);
    this.zustandSpeichern();
    this.taeglich(z);
    return offen - n;
  }
  private taeglich(z: Zustand) {
    const tag = new Date().toISOString().slice(0, 10);
    if (this.meta("sicherung") === tag) return;
    this.ctx.storage.transactionSync(() => {
      this.meta("sicherung", tag);
      this.sql(
        "INSERT INTO sicherungen (tag, daten) VALUES (?, ?) ON CONFLICT (tag) DO UPDATE SET daten = excluded.daten",
        tag,
        JSON.stringify(z),
      );
      this.sql(
        "DELETE FROM sicherungen WHERE tag NOT IN (SELECT tag FROM sicherungen ORDER BY tag DESC LIMIT ?)",
        spiel.grenzen.sicherungenBehalten,
      );
      this.sql("DELETE FROM chat WHERE id <= (SELECT MAX(id) FROM chat) - ?", spiel.grenzen.chatBehalten);
      this.sql("DELETE FROM geraetecodes WHERE bis < ?", Date.now());
    });
  }
  private async weckerStellen() {
    if (!this.z || this.pausiertSeit !== null) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    // Zwischentermine (fertige Bauten, Auktionsende) nur, wenn jemand zusieht. Sonst reicht der nächste Tick.
    const ziel = this.onlineSpieler().size ? this.sim.naechstesEreignis(this.z) : this.z.naechsterTick;
    const zeit = Math.max(Date.now() + (this.rueckstand() > 1 ? 250 : 20), Math.ceil(ziel + this.versatz));
    const jetzt = await this.ctx.storage.getAlarm();
    if (jetzt === zeit) return;
    this.zaehle(1);
    await this.ctx.storage.setAlarm(zeit);
  }
  override async alarm() {
    try {
      const z = this.z;
      if (z && this.pausiertSeit === null) {
        const rest = this.ticksNachholen();
        const jetzt = this.spielzeit();
        // Genau bis zum Termin rechnen, damit das Nachspielen denselben Weg nimmt. Kommt der Alarm doppelt, ist nichts fällig.
        for (let i = 0; i < 50 && rest <= 0; i++) {
          const t = this.sim.naechstesEreignis(z);
          if (t > jetzt || t >= z.naechsterTick) break;
          this.sim.tick(z, t - z.jetzt);
        }
        this.sendeAnAlle(true);
      }
    } catch (e) {
      this.verwerfen(e);
      await this.ctx.storage.setAlarm(Date.now() + 30 * SEKUNDE);
      return;
    }
    await this.weckerStellen();
  }

  // ---------- Aktionen ----------

  /** Einziger Weg für Änderungen durch Menschen: Zeit nachziehen, prüfen, ausführen, ins Journal, dann erst antworten. */
  private ausfuehren(e: Eintrag, dabei?: (ergebnis: string | undefined) => void): string | undefined {
    if (!this.z) throw new Spielfehler("Es gibt noch keine Welt.");
    if (this.pausiertSeit !== null && !("system" in e)) throw new Spielfehler("Die Welt ist gerade pausiert.");
    if (this.ticksNachholen() > 0) throw new Spielfehler("Die Welt holt gerade Zeit nach. Versuch es gleich noch einmal.");
    const z = this.z;
    if (!("system" in e) && z.spieler[e.spieler]?.aktionen.includes(e.id)) return undefined;
    const t = Math.max(z.jetzt, Math.floor(this.spielzeit()));
    this.sim.tick(z, t - z.jetzt);
    const schreibe = (x: Eintrag) => this.sql("INSERT INTO journal (zeit, eintrag) VALUES (?, ?)", t, JSON.stringify(x));
    try {
      const ergebnis = this.wendeAn(z, e);
      this.ctx.storage.transactionSync(() => {
        schreibe(e);
        dabei?.(ergebnis);
      });
      return ergebnis;
    } catch (fehler) {
      if (fehler instanceof Spielfehler) {
        // Abgelehnt, aber die Zeit ist weitergelaufen. Auch das gehört ins Journal.
        schreibe({ system: { typ: "zeit" } });
        throw fehler;
      }
      this.verwerfen(fehler);
      throw new Spielfehler("Das hat nicht geklappt. Der Fehler ist notiert.");
    }
  }

  // ---------- HTTP ----------

  override async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const pfad = url.pathname.slice(5);
    try {
      const sitzung = await this.sitzungAus(req);
      if (pfad === "ws") return await this.verbinden(req, sitzung);
      if (req.method === "GET" && pfad === "status") return antwort(this.status(sitzung?.spieler ?? null));
      if (pfad.startsWith("admin")) {
        if (!sitzung || sitzung.spieler !== this.meta("admin")) return antwort({ fehler: "Nur für die Spielleitung." }, 403);
        return await this.verwaltung(pfad, req, url);
      }
      if (req.method !== "POST") return antwort({ fehler: "Nicht gefunden." }, 404);
      const ip = req.headers.get("cf-connecting-ip") ?? "lokal";
      if (!this.zugangsBremse.erlaubt(ip, Date.now())) return antwort({ fehler: "Zu viele Versuche. Warte kurz." }, 429);
      const daten = await koerper(req, 4096);
      switch (pfad) {
        case "welt":
          return await this.weltAnlegen(daten);
        case "beitreten":
          return await this.beitreten(daten);
        case "geraet":
          return await this.geraetAnmelden(daten);
        case "geraetecode": {
          if (!sitzung) return antwort({ fehler: "Nicht angemeldet." }, 401);
          const code = lesbarerCode(12);
          const h = await hash(code);
          this.sql("DELETE FROM geraetecodes WHERE spieler = ?", sitzung.spieler);
          this.sql("INSERT INTO geraetecodes (hash, spieler, bis) VALUES (?, ?, ?)", h, sitzung.spieler, Date.now() + 10 * 60 * SEKUNDE);
          return antwort({ code: code.replace(/(.{4})(?=.)/g, "$1-") });
        }
        case "abmelden":
          if (sitzung) {
            this.sql("DELETE FROM sitzungen WHERE hash = ?", sitzung.sitzung);
            for (const ws of this.ctx.getWebSockets())
              if ((ws.deserializeAttachment() as Anhang).sitzung === sitzung.sitzung) ws.close(4001, "abgemeldet");
          }
          return antwort({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax` });
      }
      return antwort({ fehler: "Nicht gefunden." }, 404);
    } catch (e) {
      if (e instanceof Spielfehler) return antwort({ fehler: e.message }, 400);
      if (e instanceof v.ValiError || e instanceof SyntaxError) return antwort({ fehler: "Diese Eingabe ist ungültig." }, 400);
      console.error(e);
      return antwort({ fehler: "Unerwarteter Fehler." }, 500);
    }
  }
  private status(spieler: string | null): StatusAntwort {
    const s = spieler ? this.z?.spieler[spieler] : undefined;
    return {
      bau: BAU,
      welt: this.z !== null,
      spieler: s ? { id: s.id, name: s.name, admin: this.meta("admin") === s.id } : null,
      land: spiel.land.name,
      waehrung: spiel.land.waehrung,
      startkapital: spiel.start.startkapitalTaler,
      erbeZusatz: spiel.herkunft.erbeZusatzkapital,
      oekonomFehler: spiel.herkunft.oekonomGenauigkeit,
    };
  }
  private async sitzungAus(req: Request): Promise<Anhang | null> {
    const m = /(?:^|;\s*)__Host-sitzung=([\w-]{43})/.exec(req.headers.get("cookie") ?? "");
    if (!m?.[1]) return null;
    const h = await hash(m[1]);
    const r = this.sql<{ spieler: string }>("SELECT spieler FROM sitzungen WHERE hash = ?", h)[0];
    return r && this.z?.spieler[r.spieler] ? { spieler: r.spieler, sitzung: h } : null;
  }
  private neueSitzung(): { cookie: Record<string, string>; hash: Promise<string> } {
    const g = geheimnis();
    return { cookie: { "set-cookie": `${COOKIE}=${g}; Max-Age=34560000; Path=/; HttpOnly; Secure; SameSite=Lax` }, hash: hash(g) };
  }
  private sitzungSpeichern(h: string, spieler: string) {
    this.sql("INSERT INTO sitzungen (hash, spieler, seit) VALUES (?, ?, ?)", h, spieler, Date.now());
    // Höchstens 10 Geräte je Spieler
    this.sql(
      "DELETE FROM sitzungen WHERE spieler = ? AND hash NOT IN (SELECT hash FROM sitzungen WHERE spieler = ? ORDER BY seit DESC LIMIT 10)",
      spieler,
      spieler,
    );
  }

  private async weltAnlegen(daten: unknown): Promise<Response> {
    const d = v.parse(
      v.strictObject({
        schluessel: v.pipe(v.string(), v.maxLength(200)),
        name: nameSchema,
        herkunft: v.picklist(["erbe", "oekonom"]),
        spieler: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(50)),
      }),
      daten,
    );
    const soll = this.env.EINRICHTUNGSSCHLUESSEL;
    if (!soll || !(await gleich(d.schluessel, soll))) throw new Spielfehler("Der Einrichtungsschlüssel stimmt nicht.");
    const sitzung = this.neueSitzung();
    const h = await sitzung.hash;
    if (this.z) throw new Spielfehler("Es gibt schon eine Welt.");
    this.z = this.sim.neueWelt({
      seed: crypto.getRandomValues(new Uint32Array(1))[0] ?? 1,
      jetzt: Date.now(),
      erwarteteSpieler: d.spieler,
    });
    const einladung = lesbarerCode(12);
    let id = "";
    this.ctx.storage.transactionSync(() => {
      id = this.sim.applySystem(this.z as Zustand, { typ: "beitreten", name: d.name, herkunft: d.herkunft }) as string;
      this.meta("versatz", "0");
      this.meta("einladung", einladung);
      this.meta("admin", id);
      this.sitzungSpeichern(h, id);
      this.zustandSpeichern();
    });
    await this.weckerStellen();
    return antwort({ ok: true, einladung }, 200, sitzung.cookie);
  }
  private async beitreten(daten: unknown): Promise<Response> {
    const d = v.parse(beitrittSchema, daten);
    const soll = this.meta("einladung");
    if (!soll || !(await gleich(d.code.toUpperCase().replaceAll("-", ""), soll)))
      throw new Spielfehler("Dieser Einladungslink gilt nicht mehr.");
    const sitzung = this.neueSitzung();
    const h = await sitzung.hash;
    this.ausfuehren({ system: { typ: "beitreten", name: d.name, herkunft: d.herkunft } }, (id) => this.sitzungSpeichern(h, id as string));
    this.sendeAnAlle();
    return antwort({ ok: true }, 200, sitzung.cookie);
  }
  private async geraetAnmelden(daten: unknown): Promise<Response> {
    const d = v.parse(v.strictObject({ code: v.pipe(v.string(), v.maxLength(40)) }), daten);
    const h = await hash(d.code.toUpperCase().replaceAll(/[^A-Z0-9]/g, ""));
    const sitzung = this.neueSitzung();
    const neu = await sitzung.hash;
    // Einmalig: löschen und lesen in einem Schritt
    const r = this.sql<{ spieler: string; bis: number }>("DELETE FROM geraetecodes WHERE hash = ? RETURNING spieler, bis", h)[0];
    if (!r || r.bis < Date.now() || !this.z?.spieler[r.spieler]) throw new Spielfehler("Dieser Code ist falsch oder abgelaufen.");
    this.sitzungSpeichern(neu, r.spieler);
    return antwort({ ok: true }, 200, sitzung.cookie);
  }

  // ---------- Verwaltung ----------

  private async verwaltung(pfad: string, req: Request, url: URL): Promise<Response> {
    if (req.method === "GET" && pfad === "admin") return antwort(this.adminStatus());
    if (req.method === "GET" && pfad === "admin/sicherung") {
      const tag = url.searchParams.get("tag");
      const daten = tag
        ? this.sql<{ daten: string }>("SELECT daten FROM sicherungen WHERE tag = ?", tag)[0]?.daten
        : JSON.stringify(this.z);
      if (!daten) return antwort({ fehler: "Diese Sicherung gibt es nicht." }, 404);
      return new Response(daten, {
        headers: {
          "content-type": "application/json",
          "content-disposition": `attachment; filename="republik-${tag ?? "jetzt"}.json"`,
          "cache-control": "no-store",
        },
      });
    }
    if (req.method !== "POST") return antwort({ fehler: "Nicht gefunden." }, 404);
    if (pfad === "admin/import") {
      const z = migriere(await koerper(req, 8 * 1024 * 1024));
      this.zustandErsetzen(z);
      await this.weckerStellen();
      return antwort({ ok: true });
    }
    const d = v.parse(
      v.variant("typ", [
        v.strictObject({ typ: v.picklist(["pause", "weiter", "einladungNeu", "sichern"]) }),
        v.strictObject({ typ: v.literal("tempo"), tempo: v.nullable(v.pipe(v.number(), v.minValue(0.5), v.maxValue(60))) }),
        v.strictObject({ typ: v.literal("entfernen"), id: v.pipe(v.string(), v.maxLength(20)) }),
        v.strictObject({ typ: v.literal("wiederherstellen"), tag: v.pipe(v.string(), v.maxLength(20)) }),
      ]),
      await koerper(req, 4096),
    );
    switch (d.typ) {
      case "pause":
        if (this.pausiertSeit === null) {
          while (this.ticksNachholen() > 0);
          this.meta("pausiert", String(Date.now()));
        }
        break;
      case "weiter": {
        const seit = this.pausiertSeit;
        if (seit !== null)
          this.ctx.storage.transactionSync(() => {
            this.meta("versatz", String(this.versatz + Date.now() - seit));
            this.meta("pausiert", null);
          });
        break;
      }
      case "einladungNeu":
        this.meta("einladung", lesbarerCode(12));
        break;
      case "sichern":
        this.meta("sicherung", null);
        if (this.z) this.taeglich(this.z);
        break;
      case "tempo":
        this.ausfuehren({ system: { typ: "tempo", tempo: d.tempo } });
        break;
      case "entfernen": {
        if (d.id === this.meta("admin")) throw new Spielfehler("Du kannst dich nicht selbst entfernen.");
        this.ausfuehren({ system: { typ: "entfernen", id: d.id } }, () => {
          this.sql("DELETE FROM sitzungen WHERE spieler = ?", d.id);
          this.sql("DELETE FROM geraetecodes WHERE spieler = ?", d.id);
        });
        for (const ws of this.ctx.getWebSockets()) if ((ws.deserializeAttachment() as Anhang).spieler === d.id) ws.close(4001, "entfernt");
        break;
      }
      case "wiederherstellen": {
        const r = this.sql<{ daten: string }>("SELECT daten FROM sicherungen WHERE tag = ?", d.tag)[0];
        if (!r) throw new Spielfehler("Diese Sicherung gibt es nicht.");
        this.zustandErsetzen(migriere(JSON.parse(r.daten)));
        break;
      }
    }
    await this.weckerStellen();
    this.sendeAnAlle();
    return antwort(this.adminStatus());
  }
  /** Ersetzt die Welt. Der alte Stand wird vorher gesichert, die Uhr läuft ab dem geladenen Zeitpunkt weiter. */
  private zustandErsetzen(z: Zustand) {
    const admin = this.meta("admin");
    if (!admin || !z.spieler?.[admin]) throw new Spielfehler("In diesem Spielstand fehlt die Spielleitung.");
    const fehler = pruefeBilanz(z);
    if (fehler.length) throw new Spielfehler("Die Geldbilanz dieses Spielstands geht nicht auf.");
    this.sim.viewFor(z, admin); // wirft, wenn der Spielstand unvollständig ist
    this.ctx.storage.transactionSync(() => {
      this.sql(
        "INSERT INTO sicherungen (tag, daten) VALUES (?, ?) ON CONFLICT (tag) DO UPDATE SET daten = excluded.daten",
        `${new Date().toISOString().slice(0, 10)}-ersetzt`,
        JSON.stringify(this.z),
      );
      this.meta("versatz", String(this.pausiertSeit !== null ? this.pausiertSeit - z.jetzt : Date.now() - z.jetzt));
      this.z = z;
      this.zustandSpeichern();
      for (const s of this.sql<{ spieler: string }>("SELECT DISTINCT spieler FROM sitzungen"))
        if (!z.spieler[s.spieler]) this.sql("DELETE FROM sitzungen WHERE spieler = ?", s.spieler);
    });
    for (const ws of this.ctx.getWebSockets()) ws.close(4002, "neu laden");
  }
  private adminStatus(): AdminStatus {
    const z = this.z as Zustand;
    const online = this.onlineSpieler();
    this.zaehle(0);
    return {
      einladung: this.meta("einladung") ?? "",
      pausiert: this.pausiertSeit !== null,
      tempo: z.tempo ?? spiel.zeit.spielmonateProTag,
      tempoStandard: spiel.zeit.spielmonateProTag,
      tick: z.tick,
      rueckstandTicks: this.rueckstand(),
      zustandKb: Math.round(JSON.stringify(z).length / 1024),
      dbKb: Math.round(this.ctx.storage.sql.databaseSize / 1024),
      zeilenHeute: this.zeilen.n,
      zeilenLimit: ZEILENLIMIT,
      zeilenWarnung: this.zeilen.n >= ZEILENLIMIT * spiel.grenzen.warnungAbSchreibanteil,
      letzterFehler: this.letzterFehler,
      sicherungen: this.sql<{ tag: string; kb: number }>("SELECT tag, length(daten) / 1024 AS kb FROM sicherungen ORDER BY tag DESC"),
      spieler: Object.values(z.spieler).map((s) => ({
        id: s.id,
        name: s.name,
        firma: s.firma ? (z.firmen[s.firma]?.name ?? null) : null,
        zuletztAktiv: s.zuletztAktiv + this.versatz,
        online: online.has(s.id),
      })),
    };
  }

  // ---------- WebSocket ----------

  private async verbinden(req: Request, sitzung: Anhang | null): Promise<Response> {
    if (req.headers.get("upgrade") !== "websocket") return antwort({ fehler: "WebSocket erwartet." }, 426);
    if (!sitzung) return antwort({ fehler: "Nicht angemeldet." }, 401);
    const eigene = this.ctx.getWebSockets(sitzung.spieler);
    if (eigene.length >= 5) eigene[0]?.close(4003, "zu viele Verbindungen");
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server, [sitzung.spieler]);
    server.serializeAttachment(sitzung);
    const chat = this.sql<{ id: number; zeit: number; von: string; name: string; an: string | null; text: string }>(
      "SELECT * FROM (SELECT * FROM chat WHERE an IS NULL ORDER BY id DESC LIMIT 100) UNION SELECT * FROM (SELECT * FROM chat WHERE an IS NOT NULL AND (an = ?1 OR von = ?1) ORDER BY id DESC LIMIT 100) ORDER BY id",
      sitzung.spieler,
    );
    this.sende(server, { t: "chat", voll: true, zeilen: chat });
    this.sendeStand([server]);
    this.sendeAnAlle();
    await this.weckerStellen();
    return new Response(null, { status: 101, webSocket: client });
  }
  override async webSocketMessage(ws: WebSocket, roh: string | ArrayBuffer) {
    const { spieler } = ws.deserializeAttachment() as Anhang;
    if (typeof roh !== "string" || roh.length > 16_384) {
      ws.close(1009, "zu groß");
      return;
    }
    let id = "";
    try {
      const daten = JSON.parse(roh) as { id?: unknown };
      if (typeof daten?.id === "string") id = daten.id.slice(0, 64);
      const n = v.parse(eingangSchema, daten);
      if (!this.aktionsBremse.erlaubt(spieler, Date.now())) throw new Spielfehler("Langsamer, bitte.");
      if (n.t === "aktion") {
        const text = this.ausfuehren({ id: n.id, spieler, aktion: n.aktion }) ?? null;
        this.sende(ws, { t: "antwort", id: n.id, ok: true, text });
        this.sendeStand(this.ctx.getWebSockets(spieler));
        this.sendeAnAlle();
        await this.weckerStellen();
      } else if (n.t === "chat") {
        this.chat(spieler, n.an, n.text);
        this.sende(ws, { t: "antwort", id: n.id, ok: true, text: null });
      } else {
        const k = this.z ? this.sim.baukosten(this.z, spieler, n.art, n.anzahl) : null;
        if (k) this.sende(ws, { t: "kosten", art: n.art, anzahl: n.anzahl, ...k });
      }
    } catch (e) {
      const text = e instanceof Spielfehler ? e.message : "Diese Eingabe ist ungültig.";
      if (!(e instanceof Spielfehler || e instanceof v.ValiError || e instanceof SyntaxError)) console.error(e);
      this.sende(ws, { t: "antwort", id, ok: false, text });
    }
  }
  private chat(von: string, an: string | null, text: string) {
    const s = this.z?.spieler[von];
    if (!s) throw new Spielfehler("Unbekannter Spieler.");
    if (an !== null && (!this.z?.spieler[an] || an === von)) throw new Spielfehler("Diesen Spieler gibt es nicht.");
    if (text.length > spiel.grenzen.chatZeichen) throw new Spielfehler(`Höchstens ${spiel.grenzen.chatZeichen} Zeichen.`);
    if (!this.chatBremse.erlaubt(von, Date.now())) throw new Spielfehler("Zu viele Nachrichten. Warte ein paar Sekunden.");
    const zeit = Date.now();
    const id =
      this.sql<{ id: number }>(
        "INSERT INTO chat (zeit, von, name, an, text) VALUES (?, ?, ?, ?, ?) RETURNING id",
        zeit,
        von,
        s.name,
        an,
        text,
      )[0]?.id ?? 0;
    const zeile: ChatZeile = { id, zeit, von, name: s.name, an, text };
    const ziele = an === null ? this.ctx.getWebSockets() : [...this.ctx.getWebSockets(an), ...this.ctx.getWebSockets(von)];
    for (const ws of ziele) this.sende(ws, { t: "chat", voll: false, zeilen: [zeile] });
  }
  override async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000);
    } catch {
      // schon geschlossen
    }
    this.sendeAnAlle();
  }
  override async webSocketError() {
    this.sendeAnAlle();
  }

  private sende(ws: WebSocket, n: Ausgang) {
    try {
      ws.send(JSON.stringify(n));
    } catch {
      // Verbindung ist weg, der Browser verbindet sich neu
    }
  }
  /** Schickt jedem Socket nur die Abschnitte, die sich für ihn geändert haben. */
  private sendeStand(sockets: WebSocket[]) {
    const z = this.z;
    if (!z || !sockets.length) return;
    const online = [...this.onlineSpieler()];
    const basis: Omit<ServerStand, "admin"> = {
      bau: BAU,
      pausiert: this.pausiertSeit !== null,
      aufholen: this.rueckstand() > 1,
      online,
      versatz: this.versatz,
    };
    const admin = this.meta("admin");
    const ziele = sockets
      .filter((ws) => ws.readyState === 1)
      .map((ws) => ({ ws, spieler: (ws.deserializeAttachment() as Anhang).spieler }));
    const ansichten = this.sim.viewsFor(
      z,
      ziele.map((x) => x.spieler),
    );
    for (const { ws, spieler } of ziele) {
      const a = ansichten.get(spieler);
      if (!a) continue;
      let alt = this.gesendet.get(ws);
      const voll = !alt;
      if (!alt) {
        alt = new Map();
        this.gesendet.set(ws, alt);
      }
      const d: Record<string, unknown> = {};
      for (const k of Object.keys(a) as (keyof Ansicht)[]) {
        const text = JSON.stringify(a[k]);
        if (alt.get(k) === text) continue;
        alt.set(k, text);
        d[k] = a[k];
      }
      this.sende(ws, { t: "stand", voll, uhr: this.spielzeit(), server: { ...basis, admin: spieler === admin }, d: d as Partial<Ansicht> });
    }
  }
  /** An alle, gebündelt auf höchstens zwei Sendungen pro Sekunde. */
  private sendeAnAlle(sofort = false) {
    if (!this.ctx.getWebSockets().length) return;
    const jetzt = Date.now();
    if (sofort || jetzt - this.letzteSendung >= SENDEPAUSE) {
      if (this.sendeTimer) clearTimeout(this.sendeTimer);
      this.sendeTimer = null;
      this.letzteSendung = jetzt;
      this.sendeStand(this.ctx.getWebSockets());
    } else
      this.sendeTimer ??= setTimeout(
        () => {
          this.sendeTimer = null;
          this.letzteSendung = Date.now();
          this.sendeStand(this.ctx.getWebSockets());
        },
        500 - (jetzt - this.letzteSendung),
      );
  }
}

async function koerper(req: Request, max: number): Promise<unknown> {
  const t = await req.text();
  if (t.length > max) throw new Spielfehler("Zu viele Daten.");
  return JSON.parse(t);
}
