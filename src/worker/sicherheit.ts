const enc = new TextEncoder();

export async function hash(text: string): Promise<string> {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
/** 256 Bit Zufall als URL-sicherer Text mit 43 Zeichen. */
export function geheimnis(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
/** Gut lesbarer Code ohne verwechselbare Zeichen, 5 Bit je Zeichen. */
export function lesbarerCode(laenge: number): string {
  const z = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...crypto.getRandomValues(new Uint8Array(laenge))].map((x) => z[x & 31]).join("");
}
/** Vergleich über Hashes, damit die Dauer nichts über den Inhalt verrät. */
export async function gleich(a: string, b: string): Promise<boolean> {
  return (await hash(a)) === (await hash(b));
}

/** Eimer mit Marken: `menge` auf Vorrat, `proSekunde` nachfüllend. */
export class Bremse {
  private m = new Map<string, { n: number; t: number }>();
  private menge: number;
  private proSekunde: number;
  constructor(menge: number, proSekunde: number) {
    this.menge = menge;
    this.proSekunde = proSekunde;
  }
  erlaubt(schluessel: string, jetzt: number): boolean {
    const e = this.m.get(schluessel) ?? { n: this.menge, t: jetzt };
    e.n = Math.min(this.menge, e.n + ((jetzt - e.t) / 1000) * this.proSekunde);
    e.t = jetzt;
    const ok = e.n >= 1;
    if (ok) e.n -= 1;
    if (this.m.size > 5000) this.m.clear();
    this.m.set(schluessel, e);
    return ok;
  }
}
