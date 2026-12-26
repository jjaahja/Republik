/** Aktionen der Spielenden für die Flotte. Jede prüft alles, bevor sie etwas ändert. */
import type { Aktion } from "../shared/aktionen.ts";
import { Spielfehler } from "./basis.ts";
import { type Lage, OFFEN } from "./lage.ts";
import { einsatzbereit, fahrt, istTauchflotte, schicke, seename } from "./see.ts";
import { neueFlotte, zahlSchiffe } from "./seestart.ts";
import { type Flotte, IM_HAFEN, LANDER, type Schiffe, type StaatLage, TRAEGER, UJAGD } from "./zustand.ts";

function flotten(l: Lage, ich: number, ids: number[]): Flotte[] {
  const da = l.z.flotten.filter((f) => f.staat === ich && ids.includes(f.id));
  if (!da.length) throw new Spielfehler("Diese Flotten gibt es nicht mehr.");
  return da;
}
const dauer = (l: Lage, km: number) => {
  const h = Math.ceil(km / l.r.c.see.kmJeStunde);
  return h < 48 ? `${Math.max(6, h)} Stunden` : `${Math.round(h / 24)} Tagen`;
};

/** Taugt dieser Auftrag? Ob der Weg frei ist, prüft erst, wer ausläuft. */
export function pruefeSeeauftrag(l: Lage, da: readonly Flotte[], auftrag: number, zone: number) {
  if (!l.r.see.wege[zone]) throw new Spielfehler("Wähle eine Seezone.");
  if (auftrag === UJAGD && da.every(istTauchflotte)) throw new Spielfehler("U-Boote jagen keine U-Boote. Nimm Überwasserschiffe.");
}

export function seebefehl(l: Lage, ich: number, st: StaatLage, a: Aktion): string | undefined {
  const { z, r } = l;
  const { c, k, netz, see } = r;
  switch (a.typ) {
    case "see.auftrag": {
      const da = flotten(l, ich, a.flotten);
      if (a.auftrag === IM_HAFEN) {
        const zurueck = da.filter((f) => f.zone < 0 || fahrt(l, f, k.seezone[f.hafen] as number));
        if (!zurueck.length) throw new Spielfehler("Der Rückweg ist gesperrt.");
        for (const f of zurueck) {
          schicke(l, f, IM_HAFEN, -1);
          f.hand = 1;
        }
        return;
      }
      pruefeSeeauftrag(l, da, a.auftrag, a.zone);
      const bereit = da.filter((f) => zahlSchiffe(f.schiffe) > 0);
      if (!bereit.length) throw new Spielfehler("Alle Schiffe dieser Flotten liegen in der Werft.");
      const wege = bereit.flatMap((f) => {
        const w = fahrt(l, f, a.zone);
        return w && !(a.auftrag === UJAGD && istTauchflotte(f)) ? [{ f, km: w.km }] : [];
      });
      if (!wege.length)
        throw new Spielfehler(`${seename(l, a.zone)} ist nicht erreichbar. Eine Engstelle ist gesperrt, oder es gibt keine Verbindung.`);
      for (const { f } of wege) {
        schicke(l, f, a.auftrag, a.zone);
        f.hand = 1;
      }
      const leer = wege.filter(({ f }) => !einsatzbereit(l, f)).length;
      const text = `Ankunft in ${dauer(l, Math.max(...wege.map((w) => w.km)))}.`;
      const fehlt = da.length - wege.length;
      return [text, fehlt ? `${fehlt} von ${da.length} Flotten können nicht auslaufen.` : "", leer ? "Die Bordabwehr ist fast leer." : ""]
        .filter(Boolean)
        .join(" ");
    }
    case "see.verlegen": {
      const da = flotten(l, ich, a.flotten).filter((f) => f.hafen !== a.hafen);
      if (a.hafen >= k.n || !((k.anlagen[a.hafen] as number) & 1) || !see.wege[k.seezone[a.hafen] as number])
        throw new Spielfehler("Dort ist kein Hafen.");
      if (l.darf(ich, a.hafen) !== OFFEN || !l.freund[ich * l.S + (z.besitz[a.hafen] as number)])
        throw new Spielfehler("Das geht nur in eigenen oder verbündeten Häfen.");
      if (!da.length) throw new Spielfehler("Die Flotten liegen schon dort.");
      if (da.some((f) => zahlSchiffe(f.dock) > 0))
        throw new Spielfehler("Schiffe in der Werft können nicht verlegen. Warte die Reparatur ab oder teile die Flotte.");
      const zone = k.seezone[a.hafen] as number;
      const wege = da.flatMap((f) => {
        const w = fahrt(l, f, zone);
        return w ? [{ f, km: w.km }] : [];
      });
      if (!wege.length) throw new Spielfehler("Dorthin gibt es keinen freien Seeweg.");
      for (const { f } of wege) {
        const ausgelaufen = f.zone >= 0;
        if (!ausgelaufen) f.zone = k.seezone[f.hafen] as number;
        f.hafen = a.hafen;
        if (f.auftrag === IM_HAFEN) {
          f.auftrag = -1;
          schicke(l, f, IM_HAFEN, -1);
        }
        f.hand = 1;
      }
      return `Neuer Heimathafen ${netz.ortsname(a.hafen)}, Ankunft in ${dauer(l, Math.max(...wege.map((w) => w.km)))}.`;
    }
    case "see.teilen": {
      const [f] = flotten(l, ich, [a.flotte]) as [Flotte];
      if (z.flotten.filter((x) => x.staat === ich).length >= c.grenzen.flottenJeStaat)
        throw new Spielfehler(`Mehr als ${c.grenzen.flottenJeStaat} Flotten sind nicht möglich.`);
      if (a.schiffe.some((x, i) => x > (f.schiffe[i] as number)))
        throw new Spielfehler("So viele einsatzbereite Schiffe hat die Flotte nicht.");
      const n = zahlSchiffe(a.schiffe);
      if (!n) throw new Spielfehler("Wähle mindestens ein Schiff.");
      if (n === zahlSchiffe(f.schiffe) + zahlSchiffe(f.dock)) throw new Spielfehler("Mindestens ein Schiff muss bleiben.");
      const voll = zahlSchiffe(f.schiffe.map((x, i) => x * (c.see.bord[i] as number)));
      const mit = zahlSchiffe(a.schiffe.map((x, i) => x * (c.see.bord[i] as number)));
      const neu = neueFlotte(l, ich, f.hafen, [...a.schiffe] as Schiffe);
      Object.assign(neu, { zone: f.zone, auftrag: f.auftrag, ziel: f.ziel, weg: [...f.weg], rest: f.rest, hand: 1 });
      neu.bord = voll ? Math.floor((f.bord * mit) / voll) : 0;
      f.bord -= neu.bord;
      for (let i = 0; i <= LANDER - TRAEGER; i++) f.schiffe[i] = (f.schiffe[i] as number) - (a.schiffe[i] as number);
      return `${neu.name} ist aufgestellt.`;
    }
    case "see.vereinen": {
      const da = flotten(l, ich, a.flotten);
      const [erste, ...rest] = da as [Flotte, ...Flotte[]];
      if (!rest.length) throw new Spielfehler("Wähle mindestens zwei Flotten.");
      if (rest.some((f) => f.zone !== erste.zone || f.hafen !== erste.hafen || f.weg.length || erste.weg.length))
        throw new Spielfehler("Vereinen geht nur mit gleichem Heimathafen und am selben Ort.");
      for (const f of rest) {
        for (let i = 0; i <= LANDER - TRAEGER; i++) {
          erste.schiffe[i] = (erste.schiffe[i] as number) + (f.schiffe[i] as number);
          erste.dock[i] = (erste.dock[i] as number) + (f.dock[i] as number);
        }
        erste.bord += f.bord;
      }
      erste.hand = 1;
      z.flotten = z.flotten.filter((f) => !rest.includes(f));
      return;
    }
    case "see.name": {
      (flotten(l, ich, [a.flotte])[0] as Flotte).name = a.name;
      return;
    }
    case "see.freigeben":
      for (const f of flotten(l, ich, a.flotten)) f.hand = 0;
      return;
    case "see.stab":
      st.seestab = a.an;
      return;
    case "see.regel":
      if (a.was === "sperren") st.sperren = a.an;
      else st.kaper = a.an;
      return;
  }
}
