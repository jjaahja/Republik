/**
 * Langzeittest: npm run langzeit [-- tage]
 * Drei Welten mit 5, 20 und 50 Bots, Geldbilanz nach jedem Tick, Grafiken nach docs/langzeittest.html.
 * Dazu kleinere Welten mit anderen Startwerten, denn ein einzelner Startwert kann eine Krise verfehlen.
 */
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { spiel } from "../spiel.config.ts";
import { BRANCHEN } from "../src/sim/typen.ts";
import { NORMAL, PASSIV, type Punkt, spiele } from "./bots.ts";

interface Ergebnis {
  bots: number;
  seed: number;
  ms: number;
  ticks: number;
  aktionen: number;
  bilanzfehler: string[];
  reihe: Punkt[];
  json: number;
}

if (!isMainThread) {
  const { bots, tage, seed } = workerData as { bots: number; tage: number; seed: number };
  const t = performance.now();
  const l = spiele(spiel, { bots: Array.from({ length: bots }, (_, i) => (i % 5 === 4 ? PASSIV : NORMAL)), tage, seed });
  parentPort?.postMessage({
    bots,
    seed,
    ms: performance.now() - t,
    ticks: l.z.tick,
    aktionen: l.aktionen,
    bilanzfehler: l.bilanzfehler,
    reihe: l.reihe,
    json: JSON.stringify(l.z).length,
  } satisfies Ergebnis);
} else {
  const tage = Number(process.argv[2] ?? 100);
  const zwei = (x: number) => x.toFixed(2);
  console.log(`Langzeittest über ${tage} Tage (${(tage * 1440) / spiel.zeit.tickMinuten} Ticks), ${cpus().length} Kerne`);
  const welt = (bots: number, seed: number) =>
    new Promise<Ergebnis>((ok, fehler) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { bots, tage, seed } });
      w.on("message", ok);
      w.on("error", fehler);
    });
  // Die große Welt braucht am längsten, alles andere teilt sich die übrigen Kerne.
  const plan = [
    [50, 150],
    [20, 120],
    [20, 7],
    [12, 1],
    [12, 3],
    [12, 7],
    [5, 105],
    [5, 1],
    [5, 2],
  ] as const;
  const alle: Ergebnis[] = [];
  const offen = plan.map((p, i) => ({ p, i }));
  await Promise.all(
    Array.from({ length: Math.min(4, cpus().length) }, async () => {
      for (let n = offen.shift(); n; n = offen.shift()) alle[n.i] = await welt(n.p[0], n.p[1]);
    }),
  );
  const gezeigt = [105, 120, 150].flatMap((s) => alle.filter((l) => l.seed === s));
  let schlecht = 0;
  for (const l of alle) {
    const e = l.reihe.at(-1);
    if (!e) continue;
    const zahlenOk = l.reihe.every((p) => Object.values(p).flat().every(Number.isFinite));
    const jahre = (tage * spiel.zeit.spielmonateProTag) / 12;
    const inflation = e.preisniveau ** (1 / jahre) - 1;
    const k = konjunktur(l.reihe);
    const probleme = [
      ...l.bilanzfehler,
      ...(zahlenOk ? [] : ["ungültige Zahlen"]),
      ...(Math.abs(inflation) > 0.1 ? [`Inflation ${(inflation * 100).toFixed(1)} % pro Jahr`] : []),
      ...(k.tief < 0.8 || k.hoch > 1.35 ? [`Preise ${zwei(k.tief)} bis ${zwei(k.hoch)} des Zielpfads`] : []),
      ...(k.sprung > 0.12 ? [`Preissprung ${(k.sprung * 100).toFixed(0)} % an einem Tag`] : []),
      ...(k.arbeitslos > 0.12 ? [`im Mittel ${(k.arbeitslos * 100).toFixed(1)} % Arbeitslose`] : []),
      ...(e.groessterAnteil > 0.8 && l.bots > 5 ? ["Alleinherrscher"] : []),
      ...(l.reihe.slice(3).some((p) => p.beschaeftigung < 0.75) ? ["Massenarbeitslosigkeit"] : []),
    ];
    schlecht += probleme.length;
    console.log(
      `${l.bots} Bots, Startwert ${l.seed}: ${l.ticks} Ticks, ${(l.ms / 1000).toFixed(0)} s, ${l.aktionen} Aktionen, Zustand ${(l.json / 1024).toFixed(0)} KB | ` +
        `Preisniveau ${e.preisniveau.toFixed(2)} (${(inflation * 100).toFixed(1)} %/Jahr), gegen Zielpfad ${zwei(k.tief)} bis ${zwei(k.hoch)}, größter Tagessprung ${(k.sprung * 100).toFixed(0)} %, Arbeitslose im Mittel ${(k.arbeitslos * 100).toFixed(1)} %, höchstens ${(k.arbeitslosMax * 100).toFixed(1)} %, ` +
        `Gini ${e.gini.toFixed(2)}, reichster Spieler ${(e.groessterAnteil * 100).toFixed(0)} %, Pleiten ${e.pleiten}, Aufgaben ${e.aufgaben}, Neugründungen ${e.gruendungen} | ` +
        (probleme.length ? `PROBLEME: ${probleme.join("; ")}` : "in Ordnung"),
    );
  }
  writeFileSync(new URL("../docs/langzeittest.html", import.meta.url), bericht(gezeigt, alle, tage));
  console.log("Grafiken: docs/langzeittest.html");
  process.exit(schlecht ? 1 : 0);
}

/** Preise gegen den Zielpfad der Zentralbank und Arbeitslosigkeit, nicht nur am letzten Tag */
function konjunktur(r: Punkt[]) {
  const pfad = (p: Punkt) => (1 + spiel.zentralbank.zielInflationProJahr) ** ((p.tag * spiel.zeit.spielmonateProTag) / 12);
  const lage = r.map((p) => p.preisniveau / pfad(p));
  const al = r.map((p) => 1 - p.beschaeftigung);
  return {
    tief: Math.min(...lage),
    hoch: Math.max(...lage),
    sprung: Math.max(...r.slice(1).map((p, i) => Math.abs(p.preisniveau / (r[i]?.preisniveau ?? 1) - 1))),
    arbeitslos: al.reduce((a, x) => a + x, 0) / al.length,
    arbeitslosMax: Math.max(...al),
  };
}

interface Reihe {
  name: string;
  farbe: string;
  werte: number[];
}
function diagramm(titel: string, reihen: Reihe[], format: (x: number) => string, von = 0) {
  const B = 340;
  const H = 170;
  const l = 40;
  const u = 20;
  const alle = reihen.flatMap((r) => r.werte);
  const roh = Math.max(...alle, von + 1e-9) * 1.05;
  const p = 10 ** Math.floor(Math.log10((roh - von) / 3));
  const schritt = p * ([1, 2, 5, 10].find((f) => (roh - von) / (p * f) <= 4) ?? 10);
  const max = von + Math.ceil((roh - von) / schritt) * schritt;
  const n = reihen[0]?.werte.length ?? 1;
  const x = (i: number) => l + (i / Math.max(1, n - 1)) * (B - l - 8);
  const y = (w: number) => 8 + (1 - (w - von) / (max - von)) * (H - u - 8);
  let g = "";
  for (let w = von; w <= max + 1e-9; w += schritt)
    g += `<line x1="${l}" x2="${B - 8}" y1="${y(w)}" y2="${y(w)}" class="g"/><text x="${l - 5}" y="${y(w) + 3.5}" text-anchor="end">${format(w)}</text>`;
  for (const t of [1, Math.round(n / 2), n])
    g += `<text x="${x(t - 1)}" y="${H - 4}" text-anchor="${t === n ? "end" : "middle"}">Tag ${t}</text>`;
  for (const r of reihen)
    g += `<polyline points="${r.werte.map((w, i) => `${x(i).toFixed(1)},${y(w).toFixed(1)}`).join(" ")}" stroke="${r.farbe}"/>`;
  const daten = JSON.stringify({ l, B, r: reihen.map((r) => [r.name, r.farbe, r.werte.map(format)]) }).replaceAll('"', "&quot;");
  const legende =
    reihen.length > 1 ? `<ul>${reihen.map((r) => `<li><i style="background:${r.farbe}"></i>${r.name}</li>`).join("")}</ul>` : "";
  return `<figure><figcaption>${titel}</figcaption>${legende}<svg viewBox="0 0 ${B} ${H}" data-d="${daten}" role="img" aria-label="${titel}">${g}<line class="k" y1="8" y2="${H - u}" visibility="hidden"/></svg></figure>`;
}
function bericht(laeufe: Ergebnis[], alle: Ergebnis[], tage: number) {
  const farben = ["#cc7a00", "#2272cc", "#1f9e77", "#a83279"];
  const pro = (x: number) => `${Math.round(x * 100)} %`;
  const zahl = (x: number) => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });
  const kurz = (x: number) => (x >= 1e6 ? `${zahl(x / 1e6)} Mio.` : x >= 1e3 ? `${zahl(Math.round(x / 1e3))} Tsd.` : zahl(x));
  const quantil = (x: number[], q: number) => [...x].sort((a, b) => a - b)[Math.floor(q * (x.length - 1))] ?? 0;
  const abschnitte = laeufe
    .map((l) => {
      const r = l.reihe;
      const e = r.at(-1);
      return `<section><h2>${l.bots} Spieler</h2><div class="r">${[
        diagramm(
          "Preise, 1 = Start",
          BRANCHEN.map((b, i) => ({ name: spiel.branchen[b].name, farbe: farben[i] ?? "", werte: r.map((p) => p.preise[i] ?? 0) })),
          zahl,
        ),
        diagramm("Beschäftigung", [{ name: "Beschäftigung", farbe: farben[0] ?? "", werte: r.map((p) => p.beschaeftigung) }], pro),
        diagramm(
          "Vermögen der Spieler in Talern",
          [
            { name: "Reichster", farbe: farben[0] ?? "", werte: r.map((p) => Math.max(...p.vermoegen)) },
            { name: "Mitte", farbe: farben[1] ?? "", werte: r.map((p) => quantil(p.vermoegen, 0.5)) },
            { name: "Ärmster", farbe: farben[2] ?? "", werte: r.map((p) => Math.min(...p.vermoegen)) },
          ],
          kurz,
        ),
        diagramm("Ungleichheit der Spieler (Gini)", [{ name: "Gini", farbe: farben[0] ?? "", werte: r.map((p) => p.gini) }], zahl),
        diagramm(
          "Schließungen seit Beginn",
          [
            { name: "Insolvenzen", farbe: farben[0] ?? "", werte: r.map((p) => p.pleiten) },
            { name: "Freiwillige Aufgaben", farbe: farben[1] ?? "", werte: r.map((p) => p.aufgaben) },
          ],
          zahl,
        ),
        diagramm("Reallohn, 1 = Start", [{ name: "Reallohn", farbe: farben[0] ?? "", werte: r.map((p) => p.lohn / p.preisniveau) }], zahl),
      ].join(
        "",
      )}</div><p>Endstand: Preisniveau ${zahl(e?.preisniveau ?? 0)}, Beschäftigung ${pro(e?.beschaeftigung ?? 0)}, ${e?.firmen} Firmen, ${l.aktionen.toLocaleString("de-DE")} Aktionen. Geldbilanz: ${l.bilanzfehler.length ? l.bilanzfehler.join("; ") : `nach allen ${l.ticks.toLocaleString("de-DE")} Ticks exakt 0`}.</p></section>`;
    })
    .join("");
  return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Langzeittest</title><style>
body{font:16px/1.5 system-ui,sans-serif;background:#fcfcfb;color:#0b0b0b;margin:0 auto;padding:24px;max-width:1160px}h1{font-size:26px;margin:0}h2{font-size:20px;margin:36px 0 8px}
.r{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:24px 20px}figure{margin:0}figcaption{font-weight:600;font-size:14px}ul{display:flex;flex-wrap:wrap;gap:4px 12px;list-style:none;padding:0;margin:2px 0;font-size:12px;color:#52514e}
i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}svg{width:100%;display:block;touch-action:pan-y}text{font-size:10px;fill:#6b6a66}.g{stroke:#e4e3df}.k{stroke:#8a8984}polyline{fill:none;stroke-width:2;stroke-linejoin:round}
#t{position:fixed;pointer-events:none;background:#fff;border:1px solid #d5d4cf;border-radius:6px;padding:6px 9px;font-size:12px;display:none;box-shadow:0 2px 8px #0002}p{color:#52514e;font-size:14px}table{border-collapse:collapse;font-size:14px}td,th{padding:4px 14px 4px 0;text-align:left;border-bottom:1px solid #e4e3df}</style>
<h1>Langzeittest über ${tage} Tage</h1><p>Bots spielen nur mit dem, was Menschen sehen. Ein Tag ist ein halbes Spieljahr. Vier von fünf Bots spielen aktiv, einer fast nur mit Automatik.</p>${abschnitte}<section><h2>Andere Startwerte</h2><p>Dieselben Regeln, anderer Zufall. „Zielpfad“ sind die Preise, die die Zentralbank anstrebt, 1 heißt genau getroffen.</p><div style="overflow-x:auto"><table><tr><th>Spieler</th><th>Startwert</th><th>Preise zum Zielpfad</th><th>größter Tagessprung</th><th>Arbeitslose im Mittel</th><th>höchstens</th></tr>${alle
    .map((l) => {
      const k = konjunktur(l.reihe);
      return `<tr><td>${l.bots}</td><td>${l.seed}</td><td>${zahl(k.tief)} bis ${zahl(k.hoch)}</td><td>${pro(k.sprung)}</td><td>${pro(k.arbeitslos)}</td><td>${pro(k.arbeitslosMax)}</td></tr>`;
    })
    .join("")}</table></div></section><div id="t"></div><script>
const t=document.getElementById("t");for(const s of document.querySelectorAll("svg")){const d=JSON.parse(s.dataset.d),n=d.r[0][2].length,k=s.querySelector(".k");s.onpointermove=e=>{const b=s.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*d.B,i=Math.max(0,Math.min(n-1,Math.round((x-d.l)/(d.B-d.l-8)*(n-1)))),px=d.l+i/(n-1)*(d.B-d.l-8);k.setAttribute("x1",px);k.setAttribute("x2",px);k.setAttribute("visibility","visible");t.replaceChildren(...["Tag "+(i+1),...d.r.map(r=>r[0]+": "+r[2][i])].map(z=>{const v=document.createElement("div");v.textContent=z;return v}));t.style.display="block";t.style.left=Math.min(innerWidth-170,e.clientX+14)+"px";t.style.top=e.clientY+14+"px"};s.onpointerleave=()=>{t.style.display="none";k.setAttribute("visibility","hidden")}}
</script></html>`;
}
