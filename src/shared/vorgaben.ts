/** Vorgaben für das Gefecht, je Armeegruppe und abweichend je Armee. Server und Oberfläche rechnen gleich. */
export interface Vorgabe {
  /** Unter dieser Kampffähigkeit in Prozent wird eine Brigade abgelöst, -1 = keine Vorgabe */
  abloesen: number;
  /** So viel Prozent der Soldaten darf ein Angriff kosten, 0 = ohne Grenze, -1 = keine Vorgabe */
  verluste: number;
  /** Was dann geschieht: 0 Pause und neuer Anlauf, 1 der Angriff endet, -1 = keine Vorgabe */
  dann: number;
  /** Diesen Teil der Granaten in Prozent hält die Artillerie für die Abwehr zurück, -1 = keine Vorgabe */
  granaten: number;
}
export const PAUSE = 0;
export const ENDE = 1;
export const ohneVorgabe = (): Vorgabe => ({ abloesen: -1, verluste: -1, dann: -1, granaten: -1 });
/** Was für eine Armee gilt: ihre eigene Vorgabe, sonst die der Gruppe. -1 heißt, niemand hat etwas vorgegeben. */
export function geltend(armee: Vorgabe, gruppe: Vorgabe | undefined): Vorgabe {
  const x = (f: keyof Vorgabe) => (armee[f] >= 0 ? armee[f] : (gruppe?.[f] ?? -1));
  return { abloesen: x("abloesen"), verluste: x("verluste"), dann: x("dann"), granaten: x("granaten") };
}
