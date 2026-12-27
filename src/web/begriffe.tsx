/** Kurze Erklärungen zu Begriffen, mit den Zahlen dieser Partie. Schlüssel ist die Beschriftung in der Oberfläche. */
import { type ReactNode, useId, useState } from "react";
import { spiel } from "../../spiel.config.ts";

const c = spiel;
const pro = (x: number) => `${Math.round(x * 100)} %`;
const tage = (stunden: number) => (stunden < 48 ? `${Math.round(stunden)} Stunden` : `${Math.round(stunden / 24)} Tage`);
const satz = (l: readonly number[]) => `${l.slice(0, -1).map(pro).join(", ")} und ${pro(l.at(-1) as number)}`;

const einsatzbereit = "Nur einsatzbereites Gerät zählt. Beschädigtes wird nach und nach repariert, ohne dass du etwas tun musst.";
const vorbereitung = `Voll nach ${tage(c.armee.planStunden)} ohne Angriff, dann wirkt die Truppe um ${pro(c.armee.planBonus)} stärker. Im Angriff schwindet der Vorteil in rund ${tage(1 / c.armee.planVerfallJeStunde)}, danach lohnt sich eine Pause.`;
const erfahrung = `Generäle lernen im Gefecht. Volle Erfahrung bringt ihrer Armee ${pro(c.generaele.erfahrung)} mehr Wirkung.`;

export const BEGRIFFE: Readonly<Record<string, string>> = {
  Kampffähigkeit: `Wie geordnet und ausgeruht die Truppe ist. Gefechte senken sie, bei voller Versorgung erholt sie sich um ${pro(c.kampf.orgaErholung * 24)} am Tag. Unter ${pro(c.kampf.rueckzugOrga)} weicht eine Brigade zurück.`,
  Nachschub: `Wie viel vom Bedarf ankommt. Er rollt über Bahn und Straßen von den Depots in großen Städten an. ${c.nachschub.reichweite} Wegstunden vom Depot entfernt kommt noch ein Drittel an.`,
  Vorrat: `Was die Truppe bei sich hat. Abgeschnitten reicht ein voller Vorrat ${c.nachschub.vorratTage} Tage. Ist er leer, wirkt sie nur noch zu ${pro(c.kampf.erschoepftAnteil)}.`,
  Eingegraben: `Wer stehen bleibt, baut Stellungen. Nach ${tage(c.kampf.eingrabenStunden)} sind sie fertig und machen die Abwehr um ${pro(c.kampf.eingrabenBonus)} stärker. Beim Vorrücken gehen sie verloren.`,
  Vorbereitung: vorbereitung,
  Schwung: vorbereitung,
  Erfahrung: erfahrung,
  Kampferfahrung: `Brigaden lernen in jedem Gefecht. Veteranen kämpfen bis zu ${pro(c.erfahrung.wirkung)} besser als eine geübte Truppe, Neulinge bis zu ${pro(c.erfahrung.wirkung)} schlechter. Ersatz verdünnt die Erfahrung, deshalb lohnt es sich, alte Brigaden rechtzeitig abzulösen.`,
  Stadtabschnitte: `Eine Großstadt fällt in Abschnitten. Muss der Verteidiger einen räumen, sammelt er sich im nächsten und gewinnt dabei bis zu ${pro(c.haeuserkampf.erholt)} Kampffähigkeit, aber nur mit vollem Vorrat. Wer die Stadt einschließt, verkürzt deshalb den Kampf.`,
  Umstellung: `So weit arbeitet die Wirtschaft schon für den Krieg. Die Betriebe brauchen dafür Zeit, höchstens ${pro(30 / c.ruestung.kriegswirtschaftTage)} im Monat.`,
  Kriegswirtschaft: `So weit arbeitet die Wirtschaft schon für den Krieg. Das Ziel setzt du mit der Mobilmachung: ${satz(c.industrie.auslastung)} je Stufe.`,
  Einsatzbereit: einsatzbereit,
  "Ausgebildete Reserve": `Fertig ausgebildete Soldaten, die noch keiner Brigade angehören. Sie ersetzen Verluste und füllen neue Brigaden. Die Ausbildung dauert ${c.menschen.ausbildungTage} Tage.`,
  "Rüstung am Tag": `Der Wert von Gerät und Munition, die an einem Tag entstehen. Er steigt mit der Kriegswirtschaft und sinkt, wenn Rohstoffe, Strom oder Rückhalt fehlen.`,
  Frontbreite: `Nur ein Teil der Truppe passt nach vorn: ${c.kampf.frontbreite} Punkte Breite aus einer Richtung, ${c.kampf.frontbreiteWeitere} mehr je weiterer Richtung, im Gebirge ${pro(c.kampf.platz[2] as number)} davon. Der Rest wartet dahinter und löst ab.`,
  Wirkung:
    "Vergleicht, wie viel beide Seiten im Gefecht ausrichten. Die schwächere steht bei 1. Gelände, Stellungen, Vorbereitung und Vorrat sind schon eingerechnet.",
};

/** Beschriftung, bei bekannten Begriffen mit einem Fragezeichen, das die Erklärung aufklappt */
export function useBegriff(n: string, name: ReactNode = n): [ReactNode, ReactNode] {
  const [auf, setze] = useState(false);
  const id = useId();
  const text = BEGRIFFE[n];
  if (!text) return [name, null];
  return [
    <span key="n" className="begriff">
      {name}
      <button type="button" aria-expanded={auf} aria-controls={id} aria-label={`Was heißt ${n}?`} onClick={() => setze(!auf)}>
        ?
      </button>
    </span>,
    auf ? (
      <p key="t" id={id} className="erklaerung">
        {text}
      </p>
    ) : null,
  ];
}
