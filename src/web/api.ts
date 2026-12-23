/** Aufrufe außerhalb der Dauerverbindung. */
export async function sende<T = { ok: true }>(
  pfad: string,
  daten: unknown = {},
): Promise<{ ok: true; d: T } | { ok: false; fehler: string }> {
  try {
    const r = await fetch(`/api/${pfad}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(daten) });
    const d = (await r.json()) as T & { fehler?: string };
    return r.ok ? { ok: true, d } : { ok: false, fehler: d.fehler ?? "Das hat nicht geklappt." };
  } catch {
    return { ok: false, fehler: "Keine Verbindung zum Server." };
  }
}
/** Einladungen stehen hinter der Raute, damit sie nie in Serverprotokollen landen. */
export const einladungslink = (code: string) => `${location.origin}/#einladung=${code}`;
export async function teile(text: string): Promise<"geteilt" | "kopiert" | "nichts"> {
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: "Die Republik", url: text });
      return "geteilt";
    }
    await navigator.clipboard.writeText(text);
    return "kopiert";
  } catch {
    return "nichts";
  }
}
