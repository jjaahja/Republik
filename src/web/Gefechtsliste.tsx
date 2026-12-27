/** Die Front auf einen Blick: Kilometer vor und zurück je Gegner und alle laufenden Gefechte, die schlechtesten zuerst. */
import { useEffect, useMemo, useRef } from "react";
import { spiel } from "../../spiel.config.ts";
import { Standpunkt } from "./Armeeleiste.tsx";
import { schreibt } from "./Befehlszeile.tsx";
import { frontgefechte, kmText, naechstes, vormarschJeFront } from "./frontstand.ts";
import { nameVon, wo } from "./lage.ts";
import type { Steuerung, Tafel } from "./steuerung.ts";
import { Auswahlfeld, Knopf, Kopf } from "./teile.tsx";
import { brigaden } from "./Verband.tsx";
import { welt } from "./welt.ts";

type Listentafel = Extract<Tafel, { art: "gefechte" }>;
const seitText = (h: number) => (h < 1 ? "gerade begonnen" : h < 48 ? `seit ${h} Std.` : `seit ${Math.round(h / 24)} Tagen`);
/** Armeen der gewählten Gruppe, ohne Wahl alle */
export const armeenDer = (s: Pick<Steuerung, "a">, gruppe: number | undefined) =>
  gruppe
    ? new Set(
        Object.keys(s.a.armeen)
          .map(Number)
          .filter((n) => s.a.armeen[n]?.gruppe === gruppe),
      )
    : undefined;

export function Gefechtsliste({ s, t, breit }: { s: Steuerung; t: Listentafel; breit: boolean }) {
  const { a, k, seiten } = s;
  const l = frontgefechte(a, armeenDer(s, t.gruppe));
  // biome-ignore lint/correctness/useExhaustiveDependencies: Ändert sich nur mit dem Besitz
  const fronten = useMemo(() => vormarschJeFront({ k, a, seiten }), [k, a.bewegt, a.besitz, seiten]);
  const tage = Math.round(spiel.angriff.rueckblickStunden / 24);
  const gut = l.filter((x) => x.stand >= 55).length;
  const schlecht = l.filter((x) => x.stand <= 45).length;
  const waehle = (zelle: number) => {
    // Am PC bleibt die Liste daneben offen, am Handy gehört der Platz der Karte
    s.oeffne(breit ? { ...t, zelle } : { art: "kampf", zelle });
    s.zeige(zelle);
  };
  return (
    <>
      <Kopf titel="An der Front" zu={() => s.oeffne(null)} />
      {fronten.length > 0 && (
        <section>
          <h3>Vormarsch in {tage} Tagen</h3>
          <dl className="werte">
            {fronten.map((f) => (
              <div key={f.gegner}>
                <dt>Gegen {nameVon(k, f.gegner)}</dt>
                <dd className={f.km > 0 ? "plus" : f.km < 0 ? "minus" : ""}>{kmText(f.km)}</dd>
                <dd className="volltext">
                  {f.plus} {f.plus === 1 ? "Ort" : "Orte"} gewonnen, {f.minus} verloren
                </dd>
              </div>
            ))}
          </dl>
          <p className="leise">Im Mittel über die Breite der Front, grob geschätzt.</p>
        </section>
      )}
      <section>
        <h3>{l.length === 1 ? "Ein laufendes Gefecht" : l.length ? `${l.length} laufende Gefechte` : "Laufende Gefechte"}</h3>
        {a.gruppen.length > 0 && (
          <Auswahlfeld
            name="Zeigen"
            wert={t.gruppe ?? 0}
            werte={[[0, "Alle"], ...a.gruppen.map((g) => [g.id, g.name] as const)]}
            setze={(gruppe) => s.oeffne({ art: "gefechte", ...(gruppe ? { gruppe } : {}) })}
          />
        )}
        {l.length ? (
          <p>
            {gut} gut, {schlecht} schlecht, {l.length - gut - schlecht} offen.{" "}
            <span className="nur-maus">Taste N springt zum nächsten.</span>
          </p>
        ) : (
          <p>{t.gruppe ? "Diese Armeegruppe kämpft gerade nicht." : "Gerade wird nirgends gekämpft."}</p>
        )}
        <ul className="gefechtsliste">
          {l.map((x) => (
            <li key={x.zelle}>
              <button type="button" aria-pressed={t.zelle === x.zelle} onClick={() => waehle(x.zelle)}>
                <Standpunkt stand={x.stand} />
                <strong>
                  {x.angriff ? "Angriff auf" : "Abwehr bei"} {wo(k, x.zelle)}
                </strong>
                <span>
                  {[
                    x.trend > 0 ? "wird besser" : x.trend < 0 ? "wird schlechter" : "",
                    seitText(x.dauer),
                    `${x.wir} gegen etwa ${brigaden(x.sie)}`,
                    x.armeen.length
                      ? x.armeen.map((n) => a.armeen[n]?.name ?? "").join(", ")
                      : x.kaempft
                        ? "Brigaden ohne Armee"
                        : "nur Verbündete",
                    x.armeen.length && !x.kaempft ? "gerade Kampfpause" : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {l.length > 1 && <Knopf tu={() => waehle(naechstes(l, t.zelle ?? -1))}>Zum nächsten Gefecht</Knopf>}
      </section>
    </>
  );
}
/** Zähler in der Leiste der Armeen: öffnet die Liste, die Taste N springt von Gefecht zu Gefecht */
export function Gefechtszaehler({ s, tafel }: { s: Steuerung; tafel: Tafel | null }) {
  const l = frontgefechte(s.a, armeenDer(s, tafel?.art === "gefechte" ? tafel.gruppe : undefined));
  const jetzt = useRef({ s, l, tafel });
  jetzt.current = { s, l, tafel };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key.toUpperCase() !== "N" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || schreibt(e)) return;
      const { s, l, tafel } = jetzt.current;
      const zelle = naechstes(l, tafel?.art === "gefechte" || tafel?.art === "kampf" ? (tafel.zelle ?? -1) : -1);
      if (zelle < 0) return welt.hinweis("Gerade wird nirgends gekämpft.", false);
      s.oeffne(tafel?.art === "gefechte" ? { ...tafel, zelle } : { art: "kampf", zelle });
      s.zeige(zelle);
      e.preventDefault();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  const schlechtestes = l[0];
  if (!schlechtestes) return null;
  return (
    <button
      type="button"
      className="gefechtszaehler"
      aria-label={`${l.length === 1 ? "Ein Gefecht" : `${l.length} Gefechte`}, das schlechteste steht bei ${schlechtestes.stand} %. Liste öffnen`}
      aria-pressed={tafel?.art === "gefechte"}
      title="Laufende Gefechte (N springt zum nächsten)"
      onClick={() => s.oeffne(tafel?.art === "gefechte" ? null : { art: "gefechte" })}
    >
      <Standpunkt stand={schlechtestes.stand} />
      <span>
        {l.length}
        <small>{l.length === 1 ? "Gefecht" : "Gefechte"}</small>
      </span>
    </button>
  );
}
