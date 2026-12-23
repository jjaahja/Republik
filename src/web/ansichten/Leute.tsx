import { useEffect, useId, useRef, useState } from "react";
import { einladungslink, teile } from "../api.ts";
import { alsGroschen, eingabe, geld, prozent, stueckpreis, zahl } from "../format.ts";
import { type AngebotsEntwurf, BRANCHEN, leeresPaket, type LeuteReiter, type Paket, useSpiel } from "../kontext.ts";
import { Blatt, Knopf, Reiter, Rest, Zeichen } from "../teile.tsx";
import { useLage, welt } from "../welt.ts";

export function Leute() {
  const { a, geh, leuteReiter } = useSpiel();
  const liste: [LeuteReiter, string, number?][] = [
    ["spieler", "Spieler"],
    ["handel", "Handel", a.angebote.filter((x) => x.an === a.ich.id).length],
    ["chat", "Chat"],
  ];
  return (
    <>
      <h1>Leute</h1>
      <Reiter name="Leute" liste={liste} jetzt={leuteReiter} setze={(r) => geh("leute", r)} />
      {leuteReiter === "spieler" ? <Spielerliste /> : leuteReiter === "handel" ? <Handel /> : <Chat />}
    </>
  );
}

function Spielerliste() {
  const { a, server, zeig } = useSpiel();
  const l = [...a.leute].sort((x, y) => x.rang - y.rang);
  return (
    <section>
      <table className="firmen rang">
        <thead>
          <tr>
            <th scope="col">Rang</th>
            <th scope="col">Name</th>
            <th scope="col">Vermögen</th>
          </tr>
        </thead>
        <tbody>
          {l.map((p) => (
            <tr key={p.id} className={p.id === a.ich.id ? "eigen" : ""}>
              <td>{p.rang}.</td>
              <th scope="row">
                <button type="button" onClick={() => zeig({ art: "spieler", id: p.id })}>
                  <span>
                    {p.name}
                    {server.online.includes(p.id) && <span className="online"> online</span>}
                  </span>
                  <small>{p.firma ? `${p.firma.name}, ${a.regeln.branchen[p.firma.branche].name}` : "ohne Firma"}</small>
                </button>
              </th>
              <td>{p.id === a.ich.id ? geld(p.vermoegen) : p.vermoegen > 0 ? `ab ${geld(p.vermoegen)}` : "keins"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {a.leute.length === 1 && (
        <p>Noch bist du allein. {server.admin ? "Lade Freunde ein, dann könnt ihr handeln, konkurrieren und chatten." : ""}</p>
      )}
      {server.admin && <Einladen />}
    </section>
  );
}
export function Einladen() {
  const [code, setze] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/admin")
      .then((r) => r.json() as Promise<{ einladung?: string }>)
      .then(
        (d) => setze(d.einladung ?? null),
        () => {},
      );
  }, []);
  if (!code) return null;
  const link = einladungslink(code);
  return (
    <div className="einladung">
      <h3>Freunde einladen</h3>
      <p className="link">{link}</p>
      <Knopf
        art="haupt"
        tu={async () => {
          const r = await teile(link);
          if (r === "kopiert") welt.hinweis("Link kopiert.");
          if (r === "nichts") welt.hinweis("Kopieren ging nicht. Markiere den Link von Hand.", false);
        }}
      >
        Link teilen
      </Knopf>
    </div>
  );
}

function Handel() {
  const { a, zeig } = useSpiel();
  const neu = () => zeig({ art: "angebot", entwurf: { an: null, gibt: leeresPaket(), will: leeresPaket(), bezug: null } });
  if (!a.firma) return <p>Zum Handeln brauchst du eine eigene Firma.</p>;
  const l = [...a.angebote].sort((x, y) => Number(y.an === a.ich.id) - Number(x.an === a.ich.id) || Number(x.eigen) - Number(y.eigen));
  return (
    <section>
      <p>Tausche Waren, Geld und Firmenanteile mit anderen. Was du anbietest, wird bis zur Antwort sicher verwahrt.</p>
      <Knopf art="haupt" tu={neu}>
        Neues Angebot
      </Knopf>
      {!l.length && <p>Zurzeit gibt es keine offenen Angebote.</p>}
      <ul className="karten">
        {l.map((x) => (
          <li key={x.id}>
            <header>
              <strong>{x.eigen ? `Du an ${x.anName ?? "alle"}` : `${x.vonName} an ${x.an ? "dich" : "alle"}`}</strong>
              <Rest bis={x.bis} />
            </header>
            <dl className="tausch">
              <div>
                <dt>{x.eigen ? "Du gibst" : "Du bekommst"}</dt>
                <dd>{x.gibtText}</dd>
              </div>
              <div>
                <dt>{x.eigen ? "Du bekommst" : "Du gibst"}</dt>
                <dd>{x.willText}</dd>
              </div>
            </dl>
            {x.notiz && <p className="notiz">„{x.notiz}“</p>}
            <div className="reihe">
              {x.eigen ? (
                <Knopf tu={() => welt.tu({ typ: "angebotZurueck", id: x.id }, "Zurückgezogen, alles ist wieder bei dir.")}>
                  Zurückziehen
                </Knopf>
              ) : (
                <>
                  <Knopf art="haupt" tu={() => welt.tu({ typ: "angebotAnnehmen", id: x.id }, "Abgeschlossen!")}>
                    Annehmen
                  </Knopf>
                  <Knopf tu={() => zeig({ art: "angebot", entwurf: { an: x.von, gibt: x.will, will: x.gibt, bezug: x.id } })}>
                    Gegenangebot
                  </Knopf>
                  {x.an && (
                    <Knopf art="leise" tu={() => welt.tu({ typ: "angebotAblehnen", id: x.id })}>
                      Ablehnen
                    </Knopf>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface Seite {
  geld: string;
  gueter: Record<string, string>;
  bp: string;
  firma: string;
}
const alsSeite = (p: Paket): Seite => ({
  geld: p.geld ? eingabe(p.geld) : "",
  gueter: Object.fromEntries(BRANCHEN.map((b) => [b, p.gueter[b] ? String(p.gueter[b]).replace(".", ",") : ""])),
  bp: p.anteil ? String(p.anteil.bp / 100).replace(".", ",") : "",
  firma: p.anteil?.firma ?? "",
});
/** null, wenn eine Eingabe keine Zahl ist */
function alsPaket(s: Seite): Paket | null {
  const g = s.geld.trim() ? alsGroschen(s.geld) : 0;
  const p = leeresPaket();
  if (g === null) return null;
  p.geld = g;
  for (const b of BRANCHEN) {
    const t = (s.gueter[b] ?? "").trim().replace(",", ".");
    if (!t) continue;
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    if (Number(t) > 0) p.gueter[b] = Number(t);
  }
  const bp = s.bp.trim().replace(",", ".");
  if (bp) {
    if (!/^\d+(\.\d+)?$/.test(bp)) return null;
    if (s.firma && Number(bp) > 0) p.anteil = { firma: s.firma, bp: Math.round(Number(bp) * 100) };
  }
  return p;
}
export function AngebotFenster({ entwurf }: { entwurf: AngebotsEntwurf }) {
  const { a, zeig, geh } = useSpiel();
  const [an, setzeAn] = useState(entwurf.an ?? "");
  const [gibt, setzeGibt] = useState(() => alsSeite(entwurf.gibt));
  const [will, setzeWill] = useState(() => alsSeite(entwurf.will));
  const [notiz, setzeNotiz] = useState("");
  const id = useId();
  const f = a.firma;
  if (!f) return null;
  const partner = a.leute.find((l) => l.id === an);
  const p = alsPaket(gibt);
  const q = alsPaket(will);
  const leer = (x: Paket) => !x.geld && !x.anteil && !Object.keys(x.gueter).length;
  const bestand = (b: (typeof BRANCHEN)[number]) => (b === f.branche ? f.lager : f.vorrat[b]);
  const meine = [{ id: f.id, name: f.name }, ...f.beteiligungen.map((b) => ({ id: b.firma, name: b.name }))];
  const deine = [...(partner?.firma ? [{ id: partner.firma.id, name: partner.firma.name }] : []), { id: f.id, name: f.name }];
  const seite = (titel: string, s: Seite, setze: (x: Seite) => void, eigene: boolean) => (
    <fieldset className="seite">
      <legend>{titel}</legend>
      <label>
        <span>Geld{eigene && <small>{geld(f.kasse)} in der Firma</small>}</span>
        <input inputMode="decimal" value={s.geld} placeholder="0" onChange={(e) => setze({ ...s, geld: e.target.value })} />
      </label>
      {BRANCHEN.map((b) => (
        <label key={b}>
          <span>
            {a.regeln.branchen[b].name}
            <small>
              {eigene ? `${zahl(Math.floor(bestand(b) * 10) / 10)} vorhanden` : `Marktpreis ${stueckpreis(a.maerkte[b].preis)}`}
            </small>
          </span>
          <input
            inputMode="decimal"
            value={s.gueter[b]}
            placeholder="0"
            onChange={(e) => setze({ ...s, gueter: { ...s.gueter, [b]: e.target.value } })}
          />
        </label>
      ))}
      {(eigene || partner?.firma) && (
        <label>
          <span>
            Anteile in %
            <select value={s.firma} onChange={(e) => setze({ ...s, firma: e.target.value })} aria-label="Anteile an welcher Firma">
              <option value="">Firma wählen</option>
              {(eigene ? meine : deine).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </span>
          <input inputMode="decimal" value={s.bp} placeholder="0" onChange={(e) => setze({ ...s, bp: e.target.value })} />
        </label>
      )}
    </fieldset>
  );
  return (
    <Blatt titel={entwurf.bezug ? "Gegenangebot" : "Neues Angebot"} zu={() => zeig(null)}>
      <div className="feld">
        <label htmlFor={id}>An wen?</label>
        <select id={id} value={an} disabled={!!entwurf.bezug} onChange={(e) => setzeAn(e.target.value)}>
          <option value="">Alle Spieler</option>
          {a.leute
            .filter((l) => l.id !== a.ich.id)
            .map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
                {l.firma ? ` (${l.firma.name})` : " (ohne Firma)"}
              </option>
            ))}
        </select>
      </div>
      <div className="seiten">
        {seite("Du gibst", gibt, setzeGibt, true)}
        {seite("Du bekommst", will, setzeWill, false)}
      </div>
      <div className="feld">
        <label htmlFor={`${id}n`}>Nachricht dazu</label>
        <input id={`${id}n`} value={notiz} maxLength={140} onChange={(e) => setzeNotiz(e.target.value)} />
      </div>
      {(!p || !q) && <p className="fehler">Bitte nur Zahlen eintragen.</p>}
      {p?.anteil && p.anteil.firma === f.id && (
        <p className="leise">
          Du gibst neue Anteile aus. Der Käufer bekommt künftig {prozent(p.anteil.bp / 10000, 2)} deiner Ausschüttungen.
        </p>
      )}
      <Knopf
        art="haupt"
        voll
        aus={!p || !q || (leer(p) && leer(q))}
        tu={async () => {
          if (!p || !q) return;
          const r = await welt.tu({ typ: "angebot", an: an || null, gibt: p, will: q, notiz, bezug: entwurf.bezug }, "Angebot ist raus.");
          if (r.ok) geh("leute", "handel");
        }}
      >
        Anbieten
      </Knopf>
    </Blatt>
  );
}

function Chat() {
  const { a, chatPartner, geh, zeig } = useSpiel();
  const { chat } = useLage();
  const [text, setze] = useState("");
  const ende = useRef<HTMLLIElement>(null);
  const id = useId();
  const l = chat.filter((c) =>
    chatPartner ? (c.an === chatPartner && c.von === a.ich.id) || (c.von === chatPartner && c.an === a.ich.id) : c.an === null,
  );
  const letzte = l.at(-1)?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: bei neuer Zeile oder anderem Partner ans Ende
  useEffect(() => ende.current?.scrollIntoView({ block: "nearest" }), [letzte, chatPartner]);
  const p = a.leute.find((x) => x.id === chatPartner);
  return (
    <section className="chat">
      <div className="feld">
        <label htmlFor={id}>Gespräch</label>
        <select id={id} value={chatPartner ?? ""} onChange={(e) => geh("leute", "chat", e.target.value)}>
          <option value="">Mit allen</option>
          {a.leute
            .filter((x) => x.id !== a.ich.id)
            .map((x) => (
              <option key={x.id} value={x.id}>
                Nur mit {x.name}
              </option>
            ))}
        </select>
      </div>
      <ol className="zeilen" aria-live="polite">
        {l.map((c) => (
          <li key={c.id} className={c.von === a.ich.id ? "ich" : ""}>
            <button type="button" className="textknopf" onClick={() => zeig({ art: "spieler", id: c.von })}>
              {c.von === a.ich.id ? "Du" : c.name}
            </button>
            <time>{new Date(c.zeit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</time>
            <p>{c.text}</p>
          </li>
        ))}
        {!l.length && (
          <li className="leise">{p ? `Schreib ${p.name}. Nur ihr beide könnt das lesen.` : "Noch hat niemand etwas geschrieben."}</li>
        )}
        <li ref={ende} aria-hidden="true" />
      </ol>
      <form
        className="schreiben"
        onSubmit={async (e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          setze("");
          if (!(await welt.schreibe(chatPartner, t)).ok) setze(t);
        }}
      >
        <input
          aria-label="Nachricht"
          value={text}
          maxLength={400}
          onChange={(e) => setze(e.target.value)}
          placeholder={p ? `Nachricht an ${p.name}` : "Nachricht an alle"}
          autoComplete="off"
        />
        <button type="submit" className="rund" aria-label="Senden" disabled={!text.trim()}>
          <Zeichen n="senden" />
        </button>
      </form>
    </section>
  );
}
