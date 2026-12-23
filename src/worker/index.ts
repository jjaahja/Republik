import { Welt } from "./welt-do.ts";

export { Welt };

const KOPF = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};
const antwort = (daten: unknown, status = 200) => new Response(JSON.stringify(daten), { status, headers: KOPF });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return new Response("Nicht gefunden", { status: 404 });

    const herkunft = req.headers.get("origin");
    const ws = url.pathname === "/api/ws";
    // Fremde Seiten dürfen weder Verbindungen öffnen noch Aktionen auslösen
    if (ws || req.method !== "GET") {
      if (herkunft !== url.origin) return antwort({ fehler: "Fremde Herkunft." }, 403);
    }
    if (req.method !== "GET" && !(req.headers.get("content-type") ?? "").startsWith("application/json"))
      return antwort({ fehler: "Nur JSON." }, 415);
    // Ohne Sitzung gar nicht erst das Durable Object wecken
    const angemeldet = /(?:^|;\s*)__Host-sitzung=[\w-]{43}/.test(req.headers.get("cookie") ?? "");
    if (ws && !angemeldet) return antwort({ fehler: "Nicht angemeldet." }, 401);

    const welten = env.WELT as unknown as DurableObjectNamespace<Welt>;
    const raum = (env.RECHTSRAUM as string) === "lokal" ? welten : welten.jurisdiction("eu");
    const welt = raum.getByName("haupt");
    return welt.fetch(req);
  },
} satisfies ExportedHandler<Env>;
