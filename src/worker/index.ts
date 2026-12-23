import { antwort, partie, sicher, verzeichnis } from "./gemeinsam.ts";
import { Partie } from "./partie.ts";
import { Verzeichnis } from "./verzeichnis.ts";

export { Partie, Verzeichnis };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return new Response("Nicht gefunden", { status: 404 });

    const ziel = /^\/api\/p\/([a-z2-9]{10})\/(ws|admin|admin\/sicherung|admin\/import|verlassen)$/.exec(url.pathname);
    const ws = ziel?.[2] === "ws";
    // Fremde Seiten dürfen weder Verbindungen öffnen noch Aktionen auslösen
    if ((ws || req.method !== "GET") && req.headers.get("origin") !== url.origin) return antwort({ fehler: "Fremde Herkunft." }, 403);
    if (req.method !== "GET" && !(req.headers.get("content-type") ?? "").startsWith("application/json"))
      return antwort({ fehler: "Nur JSON." }, 415);

    const cookie = req.headers.get("cookie") ?? "";
    if (!ziel) return verzeichnis(env).fetch(req);
    // Ohne Sitzung gar nicht erst ein Durable Object wecken
    if (!/(?:^|;\s*)__Host-sitzung=[\w-]{43}/.test(cookie)) return antwort({ fehler: "Nicht angemeldet." }, 401);
    return sicher(async () => {
      const id = ziel[1] as string;
      const { sitzung, dabei } = await verzeichnis(env).pruefe(cookie, id);
      if (!sitzung) return antwort({ fehler: "Nicht angemeldet." }, 401);
      if (!dabei) return antwort({ fehler: "Du gehörst nicht zu dieser Partie." }, 403);
      // Diese Kopfzeilen setzt nur der Worker, mitgeschickte werden überschrieben
      const kopf = new Headers(req.headers);
      kopf.set("x-konto", sitzung.konto);
      kopf.set("x-sitzung", sitzung.hash);
      return partie(env, id).fetch(new Request(req, { headers: kopf }));
    });
  },
} satisfies ExportedHandler<Env>;
