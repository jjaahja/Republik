import type { Ansicht } from "../sim/index.ts";

const z0 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const z1 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const z2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const zahl = (x: number) => (Math.abs(x) < 10 && x % 1 ? z1 : z0).format(x);
/** Groschen als Taler, große Beträge gekürzt. */
export function geld(g: number, genau = false): string {
  const t = g / 100;
  const b = Math.abs(t);
  const m = t < 0 ? "−" : "";
  if (genau || b < 1000) return `${m}${(b < 100 && Math.round(b * 100) % 100 ? z2 : z0).format(b)} T`;
  if (b < 100_000) return `${m}${z0.format(b)} T`;
  if (b < 1e6) return `${m}${z0.format(b / 1000)} Tsd. T`;
  return `${m}${z2.format(b / 1e6)} Mio. T`;
}
/** Stückpreise immer auf den Groschen genau. */
export const stueckpreis = (g: number) => `${(g < 1e6 ? z2 : z0).format(g / 100)} T`;
export const mitVorzeichen = (g: number) => (g > 0 ? `+${geld(g)}` : geld(g));
export const prozent = (x: number, stellen = 0) =>
  `${new Intl.NumberFormat("de-DE", { maximumFractionDigits: stellen }).format(x * 100)} %`;
export function dauer(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return m < 10 ? `${m}:${String(s % 60).padStart(2, "0")} min` : `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60 ? `${m % 60} min` : ""}`.trim();
  return `${Math.floor(h / 24)} Tage`;
}
export const vor = (ms: number) => (ms < 60_000 ? "gerade eben" : `vor ${dauer(ms).replace(/:\d\d min/, " min")}`);
export const ware = (n: number, r: Ansicht["regeln"]["branchen"]["nahrung"]) => `${zahl(n)} ${n === 1 ? r.einheit : r.mehrzahl}`;
/** Liest deutsche Eingaben wie „1.250,50“ als Groschen. */
export function alsGroschen(text: string): number | null {
  const t = text.trim().replace(/\s|T$/g, "");
  if (!/^\d{1,3}(\.\d{3})+(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(t)) return null;
  const n = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) ? t.replaceAll(".", "").replace(",", ".") : t.replace(",", ".");
  return Math.round(Number(n) * 100);
}
export const eingabe = (g: number) => (g % 100 ? (g / 100).toFixed(2).replace(".", ",") : String(g / 100));
