/**
 * Durable Object „Partie“: genau eines je Partie.
 *
 * Speichern: Der ganze Zustand steht in einer Zeile. Dazwischen steht jede Aktion im Journal, zusammen mit der
 * Spielstunde, in der sie ankam. Beim Aufwachen wird der letzte Zustand geladen und das Journal nachgespielt.
 * Echte Zeit kommt nur in der Uhr vor, nie in der Simulation. Deshalb ändern Pause und Tempo nichts am Ergebnis.
 *
 * Dauerwelt: Ein Alarm je Spielstunde, danach wird gespeichert, und das Objekt darf schlafen.
 * Spielabend: Die Uhr läuft als Kette von Zeitgebern, solange jemand mit Staat verbunden ist, und gespeichert wird
 * alle paar Sekunden. Nach einem Absturz fehlen höchstens diese Sekunden Spielzeit, aber keine Aktion.
 */
import { DurableObject } from "cloudflare:workers";
import * as v from "valibot";
import { spiel } from "../../spiel.config.ts";
import { eingangSchema } from "../shared/aktionen.ts";
import type { AdminStatus, Ausgang, ChatZeile, ServerStand } from "../shared/nachrichten.ts";
import heere from "../shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { Merker } from "../shared/teilsendung.ts";
import { type Aktion, erstelleSim, type Sim, type Spielart, Spielfehler, type SystemAktion, type Zustand } from "../sim/index.ts";
import { antwort, Datenbank, koerper, SEKUNDE, sicher, verzeichnis } from "./gemeinsam.ts";
import { ladeKarte } from "./karte.ts";
import { Bremse, lesbarerCode } from "./sicherheit.ts";

declare const __BAU__: string;
const ZEILENLIMIT = 100_000;
const SENDEPAUSE = SEKUNDE / spiel.grenzen.sendenProSekunde;

/** Ein Journaleintrag: Spieleraktion oder Verwaltungsaktion. */
type Eintrag = { id: string; spieler: string; aktion: Aktion } | { system: SystemAktion };
interface Anhang {
  spieler: string;
  sitzung: string;
}
/**
 * Karte und Simulation für alle Partien, die Cloudflare im selben Prozess hält. Zusammen haben sie nur 128 MB, eine Simulation braucht rund 50.
 * Spielstände stehen nie darin, die gehören jeder Partie allein. Geteilt wird der fertige Wert und kein Promise, das wäre zwischen Objekten verboten.
 */
let geteilt: Sim | null = null;
const anhang = (ws: WebSocket) => ws.deserializeAttachment() as Anhang;

export class Partie extends DurableObject<Env> {
  private db: Datenbank;
  private sim: Sim | null = null;
  private z: Zustand | null = null;
  private gesendet = new WeakMap<WebSocket, Merker>();
  private sendeTimer: ReturnType<typeof setTimeout> | null = null;
  private letzteSendung = 0;
  private abendTimer: ReturnType<typeof setTimeout> | null = null;
  /** Stufe, mit der die Uhr gerade läuft, 0 = sie steht */
  private abendStufe = 0;
  private letzteSicherung = 0;
  /** Wann zuletzt notiert wurde, welche Spielstunde der Spielabend erreicht hat */
  private letzteNotiz = 0;
  /** Konto zu Spieler und gewünschtem Tempo am Spielabend */
  private leute = new Map<string, { spieler: string; wunsch: number }>();
  private aktionsBremse = new Bremse(spiel.grenzen.aktionenStoss, spiel.grenzen.aktionenProSekunde);
  private chatBremse = new Bremse(6, 0.4);
  private letzterFehler: string | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.db = new Datenbank(ctx.storage);
    this.ctx.blockConcurrencyWhile(async () => {
      this.aufbauen();
      if (this.meta("id") === null) return;
      await this.ladeSim();
      this.laden();
      if ((await this.ctx.storage.getAlarm()) === null) await this.weckerStellen();
    });
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  // ---------- Speicher ----------

  private sql: Datenbank["sql"] = (text, ...werte) => this.db.sql(text, ...werte);
  private meta: Datenbank["meta"] = (k, w) => this.db.meta(k, w);
  private aufbauen() {
    this.db.aufbauen([
      [
        "CREATE TABLE zustand (id INTEGER PRIMARY KEY CHECK (id = 1), daten TEXT NOT NULL, verbrauch TEXT NOT NULL)",
        "CREATE TABLE journal (seq INTEGER PRIMARY KEY, stunde INTEGER NOT NULL, eintrag TEXT NOT NULL)",
        "CREATE TABLE leute (konto TEXT PRIMARY KEY, spieler TEXT NOT NULL, wunsch INTEGER NOT NULL) WITHOUT ROWID",
        "CREATE TABLE chat (id INTEGER PRIMARY KEY, zeit INTEGER NOT NULL, von TEXT NOT NULL, name TEXT NOT NULL, an TEXT, text TEXT NOT NULL)",
        "CREATE TABLE sicherungen (tag TEXT PRIMARY KEY, daten TEXT NOT NULL) WITHOUT ROWID",
      ],
    ]);
  }
  private async ladeSim(): Promise<Sim> {
    if (!geteilt) {
      const karte = await ladeKarte(this.env);
      // Während des Wartens kann eine andere Partie schneller gewesen sein
      geteilt ??= erstelleSim(spiel, karte, heere as unknown as Record<string, Streitkraft>);
    }
    this.sim = geteilt;
    return this.sim;
  }
  /** Simulation und Zustand, oder ein Fehler, wenn es hier keine Partie gibt */
  private get da(): { sim: Sim; z: Zustand } {
    if (!this.sim || !this.z) throw new Spielfehler("Diese Partie gibt es nicht mehr.");
    return { sim: this.sim, z: this.z };
  }

  /** Lädt den letzten Zustand und spielt das Journal nach. */
  private laden() {
    const { sim } = this;
    const zeile = this.sql<{ daten: string; verbrauch: string }>("SELECT daten, verbrauch FROM zustand WHERE id = 1")[0];
    this.z = null;
    if (!zeile || !sim) return;
    const verbrauch = JSON.parse(zeile.verbrauch) as { tag: string; n: number };
    if (this.db.zeilen.tag === verbrauch.tag) this.db.zeilen.n = Math.max(this.db.zeilen.n, verbrauch.n);
    const z = sim.entpacke(zeile.daten);
    for (const j of this.sql<{ stunde: number; eintrag: string }>("SELECT stunde, eintrag FROM journal ORDER BY seq")) {
      while (z.stunde < j.stunde) sim.tick(z);
      this.wendeAn(sim, z, JSON.parse(j.eintrag) as Eintrag);
    }
    // Am Spielabend ist der ganze Stand älter als die Uhr. Gleicher Stand, gleiche Befehle, gleiches Ergebnis: also nachrechnen.
    const erreicht = Number(this.meta("stunde") ?? 0);
    while (z.stunde < erreicht) sim.tick(z);
    this.z = z;
    this.leute.clear();
    for (const l of this.sql<{ konto: string; spieler: string; wunsch: number }>("SELECT * FROM leute")) this.leute.set(l.konto, l);
  }
  /** Führt einen Eintrag aus, jede Aktions-ID nur einmal. */
  private wendeAn(sim: Sim, z: Zustand, e: Eintrag): string | undefined {
    if ("system" in e) return sim.applySystem(z, e.system);
    const s = z.spieler[e.spieler];
    const r = sim.applyAction(z, e.spieler, e.aktion);
    if (s) {
      s.aktionen.push(e.id);
      if (s.aktionen.length > 60) s.aktionen.shift();
    }
    return r;
  }
  private zustandSpeichern() {
    const { sim, z } = this.da;
    this.letzteSicherung = this.letzteNotiz = Date.now();
    this.ctx.storage.transactionSync(() => {
      this.sql("DELETE FROM journal");
      this.meta("stunde", null);
      this.sql(
        "INSERT INTO zustand (id, daten, verbrauch) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET daten = excluded.daten, verbrauch = excluded.verbrauch",
        sim.packe(z),
        JSON.stringify(this.db.zeilen),
      );
    });
  }
  /** Nach einem unerwarteten Fehler zählt nur, was gespeichert ist. */
  private verwerfen(fehler: unknown) {
    const text = fehler instanceof Error ? (fehler.stack ?? fehler.message) : String(fehler);
    this.letzterFehler = `${new Date().toISOString()} ${text}`.slice(0, 2000);
    console.error(this.letzterFehler);
    this.laden();
  }

  // ---------- Zeit ----------

  private get abend() {
    return this.z?.art === "spielabend";
  }
  private get tempo() {
    return Number(this.meta("tempo") ?? spiel.zeit.spieltageProStunde);
  }
  private get msProStunde() {
    if (this.abend) return SEKUNDE / (spiel.zeit.abendStufen[Math.max(1, this.stufe()) - 1] ?? 1);
    return Math.round((3600 * SEKUNDE) / (24 * this.tempo));
  }
  /** Bei Pause steht hier, wie viele Millisekunden bis zur nächsten Spielstunde übrig waren. */
  private get pauseRest(): number | null {
    const p = this.meta("pause");
    return p === null ? null : Number(p);
  }
  /** Echte Uhrzeit, zu der die nächste Spielstunde fällig ist. */
  private get naechste() {
    return Number(this.meta("naechste") ?? 0);
  }
  private get vorbei() {
    return !this.z || this.z.stunde >= this.z.ende;
  }
  private onlineSpieler(): Set<string> {
    const s = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) if (ws.readyState === 1) s.add(anhang(ws).spieler);
    return s;
  }
  private rueckstand(): number {
    if (this.vorbei || this.abend || this.pauseRest !== null) return 0;
    const d = Date.now() - this.naechste;
    return d < 0 ? 0 : Math.floor(d / this.msProStunde) + 1;
  }
  /** Dauerwelt: rechnet fällige Spielstunden, höchstens ein Paket. Danach ist gespeichert. Liefert, wie viele noch fehlen. */
  private nachholen(): number {
    const offen = this.rueckstand();
    const n = Math.min(offen, spiel.zeit.nachholStundenProPaket);
    if (!n) return 0;
    const { sim, z } = this.da;
    for (let i = 0; i < n; i++) sim.tick(z);
    this.ctx.storage.transactionSync(() => {
      this.meta("naechste", String(this.naechste + n * this.msProStunde));
      this.zustandSpeichern();
    });
    this.taeglich();
    return offen - n;
  }
  private taeglich() {
    const { sim, z } = this.da;
    const tag = new Date().toISOString().slice(0, 10);
    if (this.meta("sicherung") === tag) return;
    this.ctx.storage.transactionSync(() => {
      this.meta("sicherung", tag);
      this.sichere(tag, sim.packe(z));
      this.sql(
        "DELETE FROM sicherungen WHERE tag NOT IN (SELECT tag FROM sicherungen ORDER BY tag DESC LIMIT ?)",
        spiel.grenzen.sicherungenBehalten,
      );
      this.sql("DELETE FROM chat WHERE id <= (SELECT MAX(id) FROM chat) - ?", spiel.grenzen.chatBehalten);
    });
  }
  private sichere(tag: string, daten: string) {
    this.sql("INSERT INTO sicherungen (tag, daten) VALUES (?, ?) ON CONFLICT (tag) DO UPDATE SET daten = excluded.daten", tag, daten);
  }
  private async weckerStellen() {
    if (this.vorbei || this.abend || this.pauseRest !== null) {
      if ((await this.ctx.storage.getAlarm()) !== null) await this.ctx.storage.deleteAlarm();
      return;
    }
    const zeit = Math.max(Date.now() + 20, this.naechste);
    if ((await this.ctx.storage.getAlarm()) === zeit) return;
    this.db.zaehle(1);
    await this.ctx.storage.setAlarm(zeit);
  }
  /** Alarme können doppelt kommen. Dann ist nichts fällig, und es passiert nichts. */
  override async alarm() {
    if (!this.z) return;
    try {
      this.nachholen();
      this.sendeAnAlle(true);
    } catch (e) {
      this.verwerfen(e);
      await this.ctx.storage.setAlarm(Date.now() + 30 * SEKUNDE);
      return;
    }
    await this.weckerStellen();
  }

  // ---------- Spielabend ----------

  /** Wünsche aller, die verbunden sind und einen Staat führen */
  private wuensche(): Record<string, number> {
    const online = this.onlineSpieler();
    const w: Record<string, number> = {};
    for (const l of this.leute.values()) if (online.has(l.spieler) && this.z?.spieler[l.spieler]?.staat) w[l.spieler] = l.wunsch;
    return w;
  }
  /** Das langsamste gewünschte Tempo gilt. So kann jeder pausieren, und niemand wird überfahren. */
  private stufe(): number {
    const w = Object.values(this.wuensche());
    return w.length ? Math.min(...w) : 0;
  }
  /** Hält die Uhr am Laufen oder an, je nachdem, was die Runde möchte. */
  private abendUhr() {
    if (!this.abend) return;
    const stufe = this.vorbei ? 0 : this.stufe();
    if (stufe === this.abendStufe) return;
    const lief = this.abendStufe > 0;
    this.abendStufe = stufe;
    if (this.abendTimer) clearTimeout(this.abendTimer);
    this.abendTimer = null;
    if (stufe) this.abendTimer = setTimeout(() => this.abendTakt(), this.msProStunde);
    else if (lief) this.zustandSpeichern();
  }
  private abendTakt() {
    this.abendTimer = null;
    if (!this.z || !this.abendStufe) return;
    const beginn = Date.now();
    try {
      const { sim, z } = this.da;
      sim.tick(z);
      if (this.vorbei || beginn - this.letzteSicherung >= spiel.zeit.abendSichernSekunden * SEKUNDE) {
        this.zustandSpeichern();
        this.taeglich();
      } else if (beginn - this.letzteNotiz >= spiel.zeit.abendNotizSekunden * SEKUNDE) {
        this.meta("stunde", String(z.stunde));
        this.letzteNotiz = beginn;
      }
      this.sendeAnAlle();
    } catch (e) {
      this.verwerfen(e);
    }
    if (this.vorbei) this.abendStufe = 0;
    else this.abendTimer = setTimeout(() => this.abendTakt(), Math.max(10, this.msProStunde - (Date.now() - beginn)));
  }
  private setzeWunsch(spieler: string, stufe: number) {
    if (!this.abend) throw new Spielfehler("Das Tempo dieser Partie bestimmt die Spielleitung.");
    for (const [konto, l] of this.leute)
      if (l.spieler === spieler && l.wunsch !== stufe) {
        l.wunsch = stufe;
        this.sql("UPDATE leute SET wunsch = ? WHERE konto = ?", stufe, konto);
      }
  }

  // ---------- Aktionen ----------

  /** Einziger Weg für Änderungen durch Menschen: Zeit nachziehen, prüfen, ausführen, ins Journal, dann erst antworten. */
  private ausfuehren(e: Eintrag, dabei?: (ergebnis: string | undefined) => void): string | undefined {
    if (this.nachholen() > 0) throw new Spielfehler("Die Partie holt gerade Zeit nach. Versuch es gleich noch einmal.");
    const { sim, z } = this.da;
    if (!("system" in e) && z.spieler[e.spieler]?.aktionen.includes(e.id)) return undefined;
    try {
      const ergebnis = this.wendeAn(sim, z, e);
      this.ctx.storage.transactionSync(() => {
        this.sql("INSERT INTO journal (stunde, eintrag) VALUES (?, ?)", z.stunde, JSON.stringify(e));
        dabei?.(ergebnis);
      });
      return ergebnis;
    } catch (fehler) {
      // Abgelehnte Aktionen haben nichts verändert, applyAction prüft immer zuerst
      if (fehler instanceof Spielfehler) throw fehler;
      this.verwerfen(fehler);
      throw new Spielfehler("Das hat nicht geklappt. Der Fehler ist notiert.");
    }
  }

  // ---------- Aufrufe vom Verzeichnis ----------

  async gruenden(d: { id: string; name: string; art: Spielart; atom: boolean; einladung: string; konto: string; spieler: string }) {
    if (this.z) return;
    const sim = await this.ladeSim();
    const z = sim.neueWelt({ seed: crypto.getRandomValues(new Uint32Array(1))[0] ?? 1, art: d.art, atom: d.atom });
    const spieler = sim.applySystem(z, { typ: "beitreten", name: d.spieler }) as string;
    this.z = z;
    this.ctx.storage.transactionSync(() => {
      this.meta("id", d.id);
      this.meta("name", d.name);
      this.meta("einladung", d.einladung);
      this.meta("leitung", spieler);
      this.meta("naechste", String(Date.now() + this.msProStunde));
      this.neuDabei(d.konto, spieler);
      this.zustandSpeichern();
    });
    await this.weckerStellen();
  }
  /** Nimmt ein Konto auf. Liefert den Grund, wenn es nicht geht. Wer schon dabei ist, bleibt einfach dabei. */
  aufnehmen(konto: string, name: string): string | null {
    if (this.leute.has(konto)) return null;
    try {
      this.ausfuehren({ system: { typ: "beitreten", name } }, (id) => this.neuDabei(konto, id as string));
    } catch (e) {
      if (e instanceof Spielfehler) return e.message;
      throw e;
    }
    this.sendeAnAlle();
    return null;
  }
  private neuDabei(konto: string, spieler: string) {
    this.sql("INSERT INTO leute (konto, spieler, wunsch) VALUES (?, ?, 0)", konto, spieler);
    this.leute.set(konto, { spieler, wunsch: 0 });
  }
  /** Gerät wurde abgemeldet */
  trenne(sitzung: string) {
    for (const ws of this.ctx.getWebSockets()) if (anhang(ws).sitzung === sitzung) ws.close(4001, "abgemeldet");
  }

  // ---------- HTTP, vom Worker schon angemeldet ----------

  override fetch(req: Request): Promise<Response> {
    return sicher(async () => {
      const url = new URL(req.url);
      const pfad = url.pathname.split("/").slice(4).join("/");
      const konto = req.headers.get("x-konto") ?? "";
      const spieler = this.leute.get(konto)?.spieler;
      if (!this.z || !spieler) return antwort({ fehler: "Du gehörst nicht zu dieser Partie." }, 403);
      if (pfad === "ws") return await this.verbinden(req, { spieler, sitzung: req.headers.get("x-sitzung") ?? "" });
      const leitung = spieler === this.meta("leitung");
      if (pfad === "verlassen" && req.method === "POST") {
        if (leitung) throw new Spielfehler("Du leitest diese Partie. Lösche sie, wenn ihr fertig seid.");
        await this.entferne(konto, spieler);
        return antwort({ ok: true });
      }
      if (!leitung) return antwort({ fehler: "Nur für die Spielleitung." }, 403);
      return await this.verwaltung(pfad, req, url);
    });
  }
  private async entferne(konto: string, spieler: string) {
    this.ausfuehren({ system: { typ: "entfernen", id: spieler } }, () => this.sql("DELETE FROM leute WHERE konto = ?", konto));
    this.leute.delete(konto);
    await verzeichnis(this.env).austreten(this.meta("id") ?? "", konto);
    for (const ws of this.ctx.getWebSockets(spieler)) ws.close(4001, "entfernt");
    this.abendUhr();
    this.sendeAnAlle();
  }

  // ---------- Verwaltung ----------

  private async verwaltung(pfad: string, req: Request, url: URL): Promise<Response> {
    const { sim, z } = this.da;
    if (req.method === "GET" && pfad === "admin") return antwort(this.adminStatus());
    if (req.method === "GET" && pfad === "admin/sicherung") {
      const tag = url.searchParams.get("tag");
      const daten = tag ? this.sql<{ daten: string }>("SELECT daten FROM sicherungen WHERE tag = ?", tag)[0]?.daten : sim.packe(z);
      if (!daten) return antwort({ fehler: "Diese Sicherung gibt es nicht." }, 404);
      return new Response(daten, {
        headers: {
          "content-type": "application/json",
          "content-disposition": `attachment; filename="weltlage-${tag ?? "jetzt"}.json"`,
          "cache-control": "no-store",
        },
      });
    }
    if (req.method !== "POST") return antwort({ fehler: "Nicht gefunden." }, 404);
    if (pfad === "admin/import") {
      const text = JSON.stringify(await koerper(req, 8 * 1024 * 1024));
      this.zustandErsetzen(text);
      await this.weckerStellen();
      return antwort({ ok: true });
    }
    const d = v.parse(
      v.variant("typ", [
        v.strictObject({ typ: v.picklist(["pause", "weiter", "einladungNeu", "sichern", "loeschen"]) }),
        v.strictObject({ typ: v.literal("tempo"), tempo: v.nullable(v.pipe(v.number(), v.minValue(0.1), v.maxValue(24))) }),
        v.strictObject({ typ: v.literal("entfernen"), id: v.pipe(v.string(), v.maxLength(20)) }),
        v.strictObject({ typ: v.literal("wiederherstellen"), tag: v.pipe(v.string(), v.maxLength(20)) }),
      ]),
      await koerper(req, 4096),
    );
    if (this.abend && ["pause", "weiter", "tempo"].includes(d.typ))
      throw new Spielfehler("Am Spielabend bestimmt die Runde gemeinsam das Tempo.");
    switch (d.typ) {
      case "pause":
        if (this.pauseRest === null) {
          while (this.nachholen() > 0);
          this.meta("pause", String(Math.max(0, this.naechste - Date.now())));
        }
        break;
      case "weiter": {
        const rest = this.pauseRest;
        if (rest !== null)
          this.ctx.storage.transactionSync(() => {
            this.meta("naechste", String(Date.now() + rest));
            this.meta("pause", null);
          });
        break;
      }
      case "einladungNeu": {
        const code = lesbarerCode(12);
        await verzeichnis(this.env).setzeEinladung(this.meta("id") ?? "", code);
        this.meta("einladung", code);
        break;
      }
      case "sichern":
        this.meta("sicherung", null);
        this.taeglich();
        break;
      case "loeschen":
        await this.loeschen();
        return antwort({ ok: true });
      case "tempo": {
        while (this.nachholen() > 0);
        const rest = this.pauseRest;
        const alt = this.msProStunde;
        // Der schon vergangene Teil der laufenden Spielstunde bleibt erhalten
        const anteil = Math.min(1, (rest ?? Math.max(0, this.naechste - Date.now())) / alt);
        this.ctx.storage.transactionSync(() => {
          this.meta("tempo", d.tempo === null ? null : String(d.tempo));
          const neu = Math.round(anteil * this.msProStunde);
          if (rest !== null) this.meta("pause", String(neu));
          else this.meta("naechste", String(Date.now() + neu));
        });
        break;
      }
      case "entfernen": {
        if (d.id === this.meta("leitung")) throw new Spielfehler("Du kannst dich nicht selbst entfernen.");
        const konto = [...this.leute].find(([, l]) => l.spieler === d.id)?.[0];
        if (!konto) throw new Spielfehler("Diesen Spieler gibt es nicht.");
        await this.entferne(konto, d.id);
        break;
      }
      case "wiederherstellen": {
        const r = this.sql<{ daten: string }>("SELECT daten FROM sicherungen WHERE tag = ?", d.tag)[0];
        if (!r) throw new Spielfehler("Diese Sicherung gibt es nicht.");
        this.zustandErsetzen(r.daten);
        break;
      }
    }
    await this.weckerStellen();
    this.sendeAnAlle();
    return antwort(this.adminStatus());
  }
  /** Löscht die Partie samt Sicherungen. Die Oberfläche fragt vorher nach. */
  private async loeschen() {
    await verzeichnis(this.env).vergiss(this.meta("id") ?? "");
    if (this.abendTimer) clearTimeout(this.abendTimer);
    this.abendTimer = null;
    this.abendStufe = 0;
    this.z = null;
    this.leute.clear();
    for (const ws of this.ctx.getWebSockets()) ws.close(4001, "gelöscht");
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.aufbauen();
  }
  /** Ersetzt den Spielstand. Der alte wird vorher gesichert. */
  private zustandErsetzen(text: string) {
    const { sim, z: alt } = this.da;
    const z = sim.entpacke(text);
    for (const l of this.leute.values())
      if (!z.spieler[l.spieler]) throw new Spielfehler("Dieser Spielstand passt nicht: Darin fehlt jemand, der mitspielt.");
    if (z.art !== alt.art) throw new Spielfehler("Dieser Spielstand gehört zu einer anderen Spielart.");
    sim.viewFor(z, this.meta("leitung") ?? ""); // wirft, wenn der Spielstand unvollständig ist
    this.ctx.storage.transactionSync(() => {
      this.sichere(`${new Date().toISOString().slice(0, 10)}-ersetzt`, sim.packe(alt));
      if (this.pauseRest === null) this.meta("naechste", String(Date.now() + this.msProStunde));
      this.z = z;
      this.zustandSpeichern();
    });
    for (const ws of this.ctx.getWebSockets()) ws.close(4002, "neu laden");
  }
  private adminStatus(): AdminStatus {
    const { sim, z } = this.da;
    this.db.zaehle(0);
    const { n } = this.db.zeilen;
    return {
      einladung: this.meta("einladung") ?? "",
      art: z.art,
      pausiert: this.abend ? this.stufe() === 0 : this.pauseRest !== null,
      tempo: this.tempo,
      tempoStandard: spiel.zeit.spieltageProStunde,
      rueckstandStunden: this.rueckstand(),
      zustandKb: Math.round(sim.packe(z).length / 1024),
      dbKb: Math.round(this.ctx.storage.sql.databaseSize / 1024),
      zeilenHeute: n,
      zeilenLimit: ZEILENLIMIT,
      zeilenWarnung: n >= ZEILENLIMIT * spiel.grenzen.warnungAbSchreibanteil,
      letzterFehler: this.letzterFehler,
      sicherungen: this.sql<{ tag: string; kb: number }>("SELECT tag, length(daten) / 1024 AS kb FROM sicherungen ORDER BY tag DESC"),
    };
  }

  // ---------- WebSocket ----------

  private async verbinden(req: Request, wer: Anhang): Promise<Response> {
    if (req.headers.get("upgrade") !== "websocket") return antwort({ fehler: "WebSocket erwartet." }, 426);
    const eigene = this.ctx.getWebSockets(wer.spieler);
    if (eigene.length >= 5) eigene[0]?.close(4003, "zu viele Verbindungen");
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server, [wer.spieler]);
    server.serializeAttachment(wer);
    const chat = this.sql<{ id: number; zeit: number; von: string; name: string; an: string | null; text: string }>(
      "SELECT * FROM (SELECT * FROM chat WHERE an IS NULL ORDER BY id DESC LIMIT 100) UNION SELECT * FROM (SELECT * FROM chat WHERE an IS NOT NULL AND (an = ?1 OR von = ?1) ORDER BY id DESC LIMIT 100) ORDER BY id",
      wer.spieler,
    );
    this.sende(server, { t: "chat", voll: true, zeilen: chat });
    this.abendUhr();
    this.sendeStand([server]);
    this.sendeAnAlle();
    await this.weckerStellen();
    return new Response(null, { status: 101, webSocket: client });
  }
  override async webSocketMessage(ws: WebSocket, roh: string | ArrayBuffer) {
    const { spieler } = anhang(ws);
    if (typeof roh !== "string" || roh.length > 32_768) {
      ws.close(1009, "zu groß");
      return;
    }
    let id = "";
    try {
      const daten = JSON.parse(roh) as { id?: unknown };
      if (typeof daten?.id === "string") id = daten.id.slice(0, 64);
      const n = v.parse(eingangSchema, daten);
      if (!this.aktionsBremse.erlaubt(spieler, Date.now())) throw new Spielfehler("Langsamer, bitte.");
      if (n.t === "chat") {
        this.chat(spieler, n.an, n.text);
        this.sende(ws, { t: "antwort", id: n.id, ok: true, text: null });
        return;
      }
      let text: string | null = null;
      if (n.t === "aktion") text = this.ausfuehren({ id: n.id, spieler, aktion: n.aktion }) ?? null;
      else this.setzeWunsch(spieler, n.stufe);
      this.abendUhr();
      this.sende(ws, { t: "antwort", id: n.id, ok: true, text });
      this.sendeStand(this.ctx.getWebSockets(spieler));
      this.sendeAnAlle();
      await this.weckerStellen();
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
    this.abendUhr();
    this.sendeAnAlle();
  }
  override async webSocketError() {
    this.abendUhr();
    this.sendeAnAlle();
  }

  private sende(ws: WebSocket, n: Ausgang) {
    try {
      ws.send(JSON.stringify(n));
    } catch {
      // Verbindung ist weg, der Browser verbindet sich neu
    }
  }
  /** Schickt jedem Socket nur, was sich für ihn geändert hat. */
  private sendeStand(sockets: WebSocket[]) {
    if (!this.z || !sockets.length) return;
    const { sim, z } = this.da;
    const stufe = this.abend ? this.stufe() : 0;
    const basis: Omit<ServerStand, "admin"> = {
      bau: __BAU__,
      partie: this.meta("name") ?? "",
      pausiert: this.vorbei || (this.abend ? stufe === 0 : this.pauseRest !== null),
      aufholen: this.rueckstand() > 1,
      online: [...this.onlineSpieler()],
      msProStunde: this.msProStunde,
      bisNaechste: this.abend ? this.msProStunde : (this.pauseRest ?? Math.max(0, this.naechste - Date.now())),
      abend: this.abend ? { stufe, stufen: spiel.zeit.abendStufen, wunsch: this.wuensche() } : null,
    };
    const leitung = this.meta("leitung");
    // Mehrere Geräte eines Spielers teilen sich eine Sicht
    const sichten = new Map<string, ReturnType<Sim["viewFor"]>>();
    for (const ws of sockets) {
      if (ws.readyState !== 1) continue;
      const { spieler } = anhang(ws);
      if (!z.spieler[spieler]) continue;
      let a = sichten.get(spieler);
      if (!a) {
        a = sim.viewFor(z, spieler);
        sichten.set(spieler, a);
      }
      let m = this.gesendet.get(ws);
      if (!m) {
        m = new Merker();
        this.gesendet.set(ws, m);
      }
      this.sende(ws, { t: "stand", ...m.vergleiche(a), server: { ...basis, admin: spieler === leitung } });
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
        SENDEPAUSE - (jetzt - this.letzteSendung),
      );
  }
}
