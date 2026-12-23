import { geld, prozent, vor, zahl } from "../format.ts";
import { BRANCHEN, FARBE, useSpiel } from "../kontext.ts";
import { Diagramm } from "../teile.tsx";
import { useTakt, welt } from "../welt.ts";
import { Kennzahl } from "./Wirtschaft.tsx";

export function Zeitung() {
  const { a } = useSpiel();
  useTakt(30_000);
  const n = [...a.nachrichten].reverse();
  const v = a.land.verlaufTag.length > 2 ? a.land.verlaufTag : a.land.verlauf;
  const art = v === a.land.verlaufTag ? ("tag" as const) : undefined;
  const zeiten = v.map((p) => p.zeit);
  const erster = v[0];
  return (
    <div className="zeitung">
      <header>
        <h1>Der Groschen</h1>
        <p>Zeitung für {a.land.name}</p>
      </header>
      {n[0] && (
        <article className="aufmacher">
          <h2>{n[0].text}</h2>
          <time>{vor(welt.jetzt() - n[0].zeit)}</time>
        </article>
      )}
      <ul className="kurz">
        {n.slice(1, 14).map((m) => (
          <li key={m.id}>
            <p>{m.text}</p>
            <time>{vor(welt.jetzt() - m.zeit)}</time>
          </li>
        ))}
      </ul>
      <section>
        <h2>Lage im Land</h2>
        <div className="kennzahlen">
          <Kennzahl name="Einwohner" was="einwohner" wert={zahl(a.land.bevoelkerung)} />
          <Kennzahl name="Arbeitslos" was="arbeitslos" wert={prozent(a.land.arbeitslos, 1)} />
          <Kennzahl name="Durchschnittslohn" was="lohnschnitt" wert={geld(a.land.lohnschnitt)} />
          <Kennzahl name="Preisniveau" was="preisniveau" wert={zahl(a.land.preisniveau * 100)} zusatz="Start war 100" />
        </div>
      </section>
      <section>
        <Diagramm
          titel="Preise, Anfang der Kurve = 100"
          art={art}
          zeiten={zeiten}
          linien={BRANCHEN.map((b, i) => ({
            name: a.regeln.branchen[b].name,
            farbe: FARBE[b],
            werte: v.map((p) => ((p.preise[i] ?? 0) / (erster?.preise[i] || 1)) * 100),
          }))}
          format={(x) => zahl(Math.round(x))}
        />
        <Diagramm
          titel="Arbeitslosigkeit"
          art={art}
          zeiten={zeiten}
          linien={[{ name: "Arbeitslos", farbe: "#b3261e", werte: v.map((p) => p.arbeitslos) }]}
          format={(x) => prozent(x, 1)}
          abNull
        />
        <Diagramm
          titel="Durchschnittslohn"
          art={art}
          zeiten={zeiten}
          linien={[{ name: "Lohn", farbe: "#12312b", werte: v.map((p) => p.lohn) }]}
          format={(x) => geld(x)}
        />
      </section>
    </div>
  );
}
