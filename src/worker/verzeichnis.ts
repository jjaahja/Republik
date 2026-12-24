/**
 * Durable Object „Verzeichnis“: genau eines. Kennt Konten, Sitzungen und die Liste der Partien, aber keine Spieldaten.
 * Es wird nur bei Anmeldung, Verbindungsaufbau und Verwaltung gebraucht, nicht während des Spiels.
 */
import { DurableObject } from "cloudflare:workers";
import * as v from "valibot";
import { spiel } from "../../spiel.config.ts";
import { beitrittSchema, nameSchema, partieSchema } from "../shared/aktionen.ts";
import type { PartieInfo, StatusAntwort } from "../shared/nachrichten.ts";
import { type Spielart, Spielfehler } from "../sim/index.ts";
import { antwort, Datenbank, koerper, partie, SEKUNDE, sicher } from "./gemeinsam.ts";
import { Bremse, geheimnis, gleich, hash, lesbarerCode } from "./sicherheit.ts";

declare const __BAU__: string;
const COOKIE = "__Host-sitzung";
export interface Sitzung {
  konto: string;
  name: string;
  hash: string;
}

export class Verzeichnis extends DurableObject<Env> {
  private db: Datenbank;
  private bremse = new Bremse(20, 0.2);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.db = new Datenbank(ctx.storage);
    this.db.aufbauen([
      [
        "CREATE TABLE konten (id TEXT PRIMARY KEY, name TEXT NOT NULL, klein TEXT NOT NULL UNIQUE, seit INTEGER NOT NULL) WITHOUT ROWID",
        "CREATE TABLE sitzungen (hash TEXT PRIMARY KEY, konto TEXT NOT NULL, seit INTEGER NOT NULL) WITHOUT ROWID",
        "CREATE TABLE geraetecodes (hash TEXT PRIMARY KEY, konto TEXT NOT NULL, bis INTEGER NOT NULL) WITHOUT ROWID",
        "CREATE TABLE partien (id TEXT PRIMARY KEY, name TEXT NOT NULL, art TEXT NOT NULL, leitung TEXT NOT NULL, einladung TEXT NOT NULL, seit INTEGER NOT NULL) WITHOUT ROWID",
        "CREATE TABLE mitglieder (konto TEXT NOT NULL, partie TEXT NOT NULL, PRIMARY KEY (konto, partie)) WITHOUT ROWID",
      ],
    ]);
  }
  private sql: Datenbank["sql"] = (text, ...werte) => this.db.sql(text, ...werte);

  // ---------- Aufrufe von Worker und Partien ----------

  private async sitzungAus(cookie: string): Promise<Sitzung | null> {
    const m = /(?:^|;\s*)__Host-sitzung=([\w-]{43})/.exec(cookie);
    if (!m?.[1]) return null;
    const h = await hash(m[1]);
    const r = this.sql<{ id: string; name: string }>(
      "SELECT k.id, k.name FROM sitzungen s JOIN konten k ON k.id = s.konto WHERE s.hash = ?",
      h,
    )[0];
    return r ? { konto: r.id, name: r.name, hash: h } : null;
  }
  /** Prüft Anmeldung und Mitgliedschaft */
  async pruefe(cookie: string, id: string): Promise<{ sitzung: Sitzung | null; dabei: boolean }> {
    const s = await this.sitzungAus(cookie);
    return { sitzung: s, dabei: !!s && this.sql("SELECT 1 FROM mitglieder WHERE konto = ? AND partie = ?", s.konto, id).length > 0 };
  }
  setzeEinladung(id: string, code: string) {
    this.sql("UPDATE partien SET einladung = ? WHERE id = ?", code, id);
  }
  austreten(id: string, konto: string) {
    this.sql("DELETE FROM mitglieder WHERE konto = ? AND partie = ?", konto, id);
  }
  vergiss(id: string) {
    this.ctx.storage.transactionSync(() => {
      this.sql("DELETE FROM mitglieder WHERE partie = ?", id);
      this.sql("DELETE FROM partien WHERE id = ?", id);
    });
  }

  // ---------- HTTP ----------

  override fetch(req: Request): Promise<Response> {
    return sicher(async () => {
      const pfad = new URL(req.url).pathname.slice(5);
      const sitzung = await this.sitzungAus(req.headers.get("cookie") ?? "");
      if (req.method === "GET" && pfad === "status") return antwort(this.status(sitzung));
      if (req.method !== "POST") return antwort({ fehler: "Nicht gefunden." }, 404);
      const ip = req.headers.get("cf-connecting-ip") ?? "lokal";
      if (!this.bremse.erlaubt(ip, Date.now())) return antwort({ fehler: "Zu viele Versuche. Warte kurz." }, 429);
      const daten = await koerper(req, 4096);
      switch (pfad) {
        case "konto":
          return await this.einrichten(daten);
        case "beitreten":
          return await this.beitreten(daten, sitzung);
        case "geraet":
          return await this.geraetAnmelden(daten);
      }
      if (!sitzung) return antwort({ fehler: "Nicht angemeldet." }, 401);
      switch (pfad) {
        case "partie":
          return await this.anlegen(daten, sitzung);
        case "geraetecode": {
          const code = lesbarerCode(12);
          const h = await hash(code);
          this.sql("DELETE FROM geraetecodes WHERE konto = ? OR bis < ?", sitzung.konto, Date.now());
          this.sql("INSERT INTO geraetecodes (hash, konto, bis) VALUES (?, ?, ?)", h, sitzung.konto, Date.now() + 10 * 60 * SEKUNDE);
          return antwort({ code: code.replace(/(.{4})(?=.)/g, "$1-") });
        }
        case "abmelden": {
          this.sql("DELETE FROM sitzungen WHERE hash = ?", sitzung.hash);
          await Promise.all(this.partienVon(sitzung.konto).map((p) => partie(this.env, p.id).trenne(sitzung.hash)));
          return antwort({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax` });
        }
      }
      return antwort({ fehler: "Nicht gefunden." }, 404);
    });
  }
  private partienVon(konto: string): PartieInfo[] {
    return this.sql<{ id: string; name: string; art: string; leitung: string; seit: number }>(
      "SELECT p.id, p.name, p.art, p.leitung, p.seit FROM mitglieder m JOIN partien p ON p.id = m.partie WHERE m.konto = ? ORDER BY p.seit DESC",
      konto,
    ).map((p) => ({ ...p, art: p.art as Spielart, leitung: p.leitung === konto }));
  }
  private status(s: Sitzung | null): StatusAntwort {
    return {
      bau: __BAU__,
      eingerichtet: this.sql("SELECT 1 FROM konten LIMIT 1").length > 0,
      konto: s && { name: s.name },
      partien: s ? this.partienVon(s.konto) : [],
    };
  }

  // ---------- Konten ----------

  /** Legt ein Konto samt Sitzung an und liefert das Cookie dazu. */
  private async neuesKonto(name: string): Promise<{ konto: string; kopf: Record<string, string> }> {
    const g = geheimnis();
    const h = await hash(g);
    const klein = name.toLocaleLowerCase("de");
    if (this.sql("SELECT 1 FROM konten WHERE klein = ?", klein).length) throw new Spielfehler("Diesen Namen gibt es schon.");
    const konto = `k${lesbarerCode(12)}`;
    this.ctx.storage.transactionSync(() => {
      this.sql("INSERT INTO konten (id, name, klein, seit) VALUES (?, ?, ?, ?)", konto, name, klein, Date.now());
      this.sitzungSpeichern(h, konto);
    });
    return { konto, kopf: this.cookie(g) };
  }
  private cookie = (g: string) => ({ "set-cookie": `${COOKIE}=${g}; Max-Age=34560000; Path=/; HttpOnly; Secure; SameSite=Lax` });
  private sitzungSpeichern(h: string, konto: string) {
    this.sql("INSERT INTO sitzungen (hash, konto, seit) VALUES (?, ?, ?)", h, konto, Date.now());
    // Höchstens 10 Geräte je Konto
    this.sql(
      "DELETE FROM sitzungen WHERE konto = ? AND hash NOT IN (SELECT hash FROM sitzungen WHERE konto = ? ORDER BY seit DESC LIMIT 10)",
      konto,
      konto,
    );
  }
  /** Konto ohne Einladung, nur mit dem Einrichtungsschlüssel des Servers */
  private async einrichten(daten: unknown): Promise<Response> {
    const d = v.parse(v.strictObject({ schluessel: v.pipe(v.string(), v.maxLength(200)), name: nameSchema }), daten);
    const soll = this.env.EINRICHTUNGSSCHLUESSEL;
    if (!soll || !(await gleich(d.schluessel, soll))) throw new Spielfehler("Der Einrichtungsschlüssel stimmt nicht.");
    const { kopf } = await this.neuesKonto(d.name);
    return antwort({ ok: true }, 200, kopf);
  }
  private async geraetAnmelden(daten: unknown): Promise<Response> {
    const d = v.parse(v.strictObject({ code: v.pipe(v.string(), v.maxLength(40)) }), daten);
    const h = await hash(d.code.toUpperCase().replaceAll(/[^A-Z0-9]/g, ""));
    const g = geheimnis();
    const neu = await hash(g);
    // Einmalig: löschen und lesen in einem Schritt
    const r = this.sql<{ konto: string; bis: number }>("DELETE FROM geraetecodes WHERE hash = ? RETURNING konto, bis", h)[0];
    if (!r || r.bis < Date.now()) throw new Spielfehler("Dieser Code ist falsch oder abgelaufen.");
    this.sitzungSpeichern(neu, r.konto);
    return antwort({ ok: true }, 200, this.cookie(g));
  }

  // ---------- Partien ----------

  private async anlegen(daten: unknown, s: Sitzung): Promise<Response> {
    const d = v.parse(partieSchema, daten);
    const zahl = (wo: string, ...w: string[]) => this.sql<{ n: number }>(`SELECT count(*) n FROM partien ${wo}`, ...w)[0]?.n ?? 0;
    if (zahl("") >= spiel.grenzen.partienGesamt)
      throw new Spielfehler("Mehr Partien gehen auf diesem Server nicht. Lösche zuerst eine alte.");
    if (zahl("WHERE leitung = ?", s.konto) >= spiel.grenzen.partienJeKonto)
      throw new Spielfehler(`Du leitest schon ${spiel.grenzen.partienJeKonto} Partien. Lösche zuerst eine.`);
    const id = lesbarerCode(10).toLowerCase();
    const einladung = lesbarerCode(12);
    this.ctx.storage.transactionSync(() => {
      this.sql(
        "INSERT INTO partien (id, name, art, leitung, einladung, seit) VALUES (?, ?, ?, ?, ?, ?)",
        id,
        d.name,
        d.art,
        s.konto,
        einladung,
        Date.now(),
      );
      this.sql("INSERT INTO mitglieder (konto, partie) VALUES (?, ?)", s.konto, id);
    });
    try {
      await partie(this.env, id).gruenden({ id, name: d.name, art: d.art, atom: d.atom, einladung, konto: s.konto, spieler: s.name });
    } catch (e) {
      this.vergiss(id);
      throw e;
    }
    return antwort({ ok: true, partie: id, einladung });
  }
  private async beitreten(daten: unknown, sitzung: Sitzung | null): Promise<Response> {
    const d = v.parse(beitrittSchema, daten);
    const code = d.code.toUpperCase().replaceAll(/[^A-Z0-9]/g, "");
    let ziel = "";
    for (const p of this.sql<{ id: string; einladung: string }>("SELECT id, einladung FROM partien"))
      if (await gleich(code, p.einladung)) ziel = p.id;
    if (!ziel) throw new Spielfehler("Dieser Einladungslink gilt nicht mehr.");
    let konto = sitzung?.konto;
    let name = sitzung?.name;
    let kopf: Record<string, string> = {};
    if (!konto || !name) {
      if (!d.name) throw new Spielfehler("Sag noch, wie du heißt.");
      name = d.name;
      ({ konto, kopf } = await this.neuesKonto(name));
    }
    const r = await partie(this.env, ziel).aufnehmen(konto, name);
    if (r !== null) {
      // Ein eben erst angelegtes Konto ohne Partie wäre nutzlos
      if (!sitzung)
        this.ctx.storage.transactionSync(() => {
          this.sql("DELETE FROM sitzungen WHERE konto = ?", konto);
          this.sql("DELETE FROM konten WHERE id = ?", konto);
        });
      throw new Spielfehler(r);
    }
    this.sql("INSERT INTO mitglieder (konto, partie) VALUES (?, ?) ON CONFLICT DO NOTHING", konto, ziel);
    return antwort({ ok: true, partie: ziel }, 200, kopf);
  }
}
