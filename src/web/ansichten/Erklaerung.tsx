/** Was eine Zahl bedeutet und wie sie gerade zustande kommt. */
import type { ReactNode } from "react";
import type { Ansicht } from "../../sim/index.ts";
import { geld, prozent, ware, zahl } from "../format.ts";
import { useSpiel } from "../kontext.ts";
import { Blatt } from "../teile.tsx";

type Text = [string, ReactNode[]];
function texte(a: Ansicht): Record<string, Text> {
  const f = a.firma;
  const r = f?.raten;
  const w = f ? a.regeln.branchen[f.branche] : a.regeln.branchen.nahrung;
  const land: Record<string, Text> = {
    vermoegen: [
      "Vermögen",
      [
        "Dein privates Geld, deine Wohnung und dein Anteil am Eigenkapital deiner Firma, zusammengezählt.",
        `Privat liegen ${geld(a.ich.privat)} auf dem Konto${f ? `, das Eigenkapital der Firma beträgt ${geld(f.eigenkapital)}` : ""}.`,
      ],
    ],
    ruf: [
      "Ruf",
      [
        "Wie sehr man dir vertraut, von 0 bis 100. Erfüllte Verträge und eine gute Adresse heben ihn, Vertragsbruch und offene Löhne senken ihn.",
      ],
    ],
    arbeitslos: [
      "Arbeitslosigkeit",
      [
        "Anteil der Menschen, die Arbeit suchen und keine haben.",
        "Ist sie niedrig, findest du schwer Leute und die Löhne steigen. Ist sie hoch, fehlt vielen das Geld zum Einkaufen.",
      ],
    ],
    lohnschnitt: ["Durchschnittslohn", ["Was Beschäftigte im Land im Monat verdienen, vor Steuern."]],
    preisniveau: [
      "Preisniveau",
      [
        `Was ein typischer Einkauf heute kostet, verglichen mit dem Start der Welt. Damals waren es 100, jetzt ${zahl(a.land.preisniveau * 100)}.`,
        "Steigt es über längere Zeit, spricht man von Inflation. Startkapital, Kreditrahmen und Baukosten wachsen mit.",
      ],
    ],
    einwohner: [
      "Einwohner",
      [
        "Simulierte Haushalte in drei Einkommensgruppen. Sie arbeiten in den Firmen und geben dort ihr Geld aus. Mit jedem neuen Mitspieler ziehen weitere Menschen zu.",
      ],
    ],
  };
  if (!f || !r) return land;
  return {
    ...land,
    kasse: [
      "Firmenkasse",
      [
        `Das Geld deiner Firma. Zurzeit kommen ${geld(r.umsatz)} im Monat herein und ${geld(r.umsatz - r.gewinn + r.tilgung)} gehen hinaus.`,
        "Privates Geld ist davon getrennt. Unter Wirtschaft, Geld verschiebst du es in beide Richtungen.",
      ],
    ],
    absatz: [
      "Verkauft",
      [
        `Was Haushalte und Firmen bei dir kaufen. Kunden wollen ${ware(r.nachfrage, w)} im Monat, herstellen kannst du ${zahl(r.kapazitaet)}.`,
        "Die Kunden verteilen sich nach Preis, Qualität, Bekanntheit, Größe und Zuverlässigkeit auf alle Firmen. Viele bleiben eine Weile, bevor sie wechseln.",
      ],
    ],
    gewinn: [
      "Gewinn",
      [
        `Umsatz ${geld(r.umsatz)}, minus Löhne ${geld(r.loehne)}, Strom ${geld(r.energie)}, Wartung ${geld(r.wartung)} und Zinsen ${geld(r.zins)}. Bleiben ${geld(r.gewinn)} im Monat.`,
        "Bauten, Forschung und Werbung sind hier nicht enthalten, die stehen im Kassenbuch.",
      ],
    ],
    marktanteil: [
      "Marktanteil",
      [
        `Von 100 Talern, die im Land für ${w.name} ausgegeben werden, landen ${zahl(f.marktanteil * 100)} bei dir.`,
        "Je größer dein Anteil, desto weniger Kunden verlierst du bei höheren Preisen. Das lockt aber neue Konkurrenten an.",
      ],
    ],
    marke: [
      "Bekanntheit",
      [
        `Zurzeit ${zahl(f.marke * 100)}. Bei doppelter Bekanntheit kommen bei gleichem Preis doppelt so viele Kunden.`,
        "Werbung hebt sie, ohne Werbung vergessen dich die Leute langsam. Kundengeschenke aus Luxusware bremsen das.",
      ],
    ],
    qualitaet: [
      "Qualität",
      [
        `Zurzeit ${zahl(f.qualitaet * 100)}. Höhere Qualität bringt mehr Kunden oder erlaubt höhere Preise.`,
        "Sie steigt durch Forschung und nähert sich ohne neue Forschung wieder dem Durchschnitt.",
      ],
    ],
    verlass: [
      "Zuverlässigkeit",
      [
        `Du konntest zuletzt etwa ${prozent(f.verlass)} der Kunden bedienen.`,
        "Wer vor leeren Regalen steht, kommt seltener wieder. Mehr Lager, mehr Produktion oder ein höherer Preis helfen.",
      ],
    ],
    personal: [
      "Beschäftigte",
      [
        `${zahl(f.personal)} Menschen arbeiten für dich, geplant sind ${zahl(f.ziel)}.`,
        "Mehr Leute stellen mehr her, aber jede zusätzliche Person an denselben Maschinen etwas weniger als die davor.",
      ],
    ],
  };
}
export function Erklaerung({ was }: { was: string }) {
  const { a, zeig } = useSpiel();
  const t = texte(a)[was];
  if (!t) return null;
  return (
    <Blatt titel={t[0]} zu={() => zeig(null)}>
      {t[1].map((x, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: feste Absätze
        <p key={i}>{x}</p>
      ))}
    </Blatt>
  );
}
