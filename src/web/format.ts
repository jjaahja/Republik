const z0 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const z1 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
export const zahl = (x: number) => z0.format(x);
/** Große Zahlen gekürzt, höchstens drei gültige Stellen: 83,5 Mio. */
function kurz(x: number): string {
  for (const [ab, name] of [
    [1e12, " Bio."],
    [1e9, " Mrd."],
    [1e6, " Mio."],
  ] as const)
    if (x >= ab) return (x / ab >= 100 ? z0 : z1).format(x / ab) + name;
  return z0.format(x >= 10_000 ? Math.round(x / 1000) * 1000 : x);
}
export const menschen = (x: number) => (x < 1 ? "unbewohnt" : kurz(x));
/** Millionen US-Dollar */
export const dollar = (mio: number) => `${kurz(mio * 1e6)} US-$`;
export const prozent = (x: number, stellen = 0) =>
  `${new Intl.NumberFormat("de-DE", { maximumFractionDigits: stellen }).format(x * 100)} %`;
const tag = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const tagKurz = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const datumKurz = (d: Date) => tagKurz.format(d);
export const datum = (d: Date) => tag.format(d);
export const uhrzeit = (d: Date) => `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
