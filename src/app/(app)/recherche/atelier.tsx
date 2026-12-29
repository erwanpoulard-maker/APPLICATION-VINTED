"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { dire } from "@/components/ui/toast";
import { formatCents } from "@/lib/money";
import { VERDICTS } from "@/lib/sourcing/equipe";
import { classer, type Objet, type Statut } from "@/lib/sourcing/objets";
import { plural } from "@/lib/text/plural";
import { deleteSourcing, setSourcingStatus } from "./actions";
import { EnvoiGemini } from "./envoi-gemini";
import { RelevePrix, VoirPrix } from "./prix-vinted";
import { Recherche, type Idee } from "./recherche";

type Vue = "choisir" | "pris" | "non";
const VUES: { cle: Vue; nom: string }[] = [
  { cle: "choisir", nom: "À choisir" },
  { cle: "pris", nom: "Pris" },
  { cle: "non", nom: "Écartés" },
];
const vueDe = (s: Statut): Vue => (s === "nouveau" ? "choisir" : s === "ecarte" ? "non" : "pris");
const PAR_PAGE = 48;
const prix = (c: number) => formatCents(c, { round: true });

/** Ce que l'objet coûte vraiment, puis ce qu'il peut rapporter. Une perte se voit. */
function Prix({ o }: { o: Objet }) {
  const c = o.cout;
  return (
    <div className="ds-prix">
      {c ? (
        <>
          <p>
            Vous revient à <b className="rv-num">{prix(c.totalCents)}</b>
          </p>
          <small>
            Temu {prix(c.prixCents)}
            {c.portCents ? ` + ${prix(c.portCents)} de port` : ""}
            {c.importCents ? ` + ${prix(c.importCents)} de douane` : ", part d’Europe"}
          </small>
        </>
      ) : (
        <p>Prix à lire sur Temu</p>
      )}
      {o.vente && o.resteCents != null ? (
        <p className="ds-reste" data-perte={o.resteCents <= 0 || undefined}>
          {o.resteCents > 0 ? `Il vous reste ${prix(o.resteCents)}` : `À perte de ${prix(-o.resteCents)}`}
          <small>
            revendu vers {prix(o.vente.cents)}, {o.vente.source === "vinted" ? "prix lus sur Vinted" : "estimation"}
          </small>
        </p>
      ) : (
        <p className="ds-reste">
          <VoirPrix mots={o.recherche ?? o.nom}>Vérifier le prix sur Vinted</VoirPrix>
        </p>
      )}
    </div>
  );
}

function Carte({ o, vue, choisir }: { o: Objet; vue: Vue; choisir: (o: Objet, s: Statut) => void }) {
  return (
    <li className="ds-objet">
      <a href={o.lien ?? undefined} target="_blank" rel="noreferrer" className="ds-photo" aria-label={`Voir sur Temu : ${o.nom}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {o.photo ? <img src={o.photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}
        {o.verdict ? <b data-avis={o.verdict.cle}>{VERDICTS[o.verdict.cle]}</b> : null}
      </a>
      <h3>
        <Link href={`/recherche/objet/${o.id}`} title={o.nom}>
          {o.nom}
        </Link>
      </h3>
      <Prix o={o} />
      <p className="ds-note">
        {[o.ventes, o.note != null ? `noté ${String(o.note).replace(".", ",")} sur 5` : null].filter(Boolean).join(", ") || "Pas encore de ventes affichées"}
      </p>
      {o.interdit ? <p className="ds-interdit">{o.raison ?? "Interdit sur Vinted."}</p> : null}
      <div className="ds-boutons">
        {vue === "choisir" ? (
          <>
            {o.interdit ? null : (
              <Button variant="primary" onClick={() => choisir(o, "garde")}>
                Je le prends
              </Button>
            )}
            <Button variant="ghost" onClick={() => choisir(o, "ecarte")}>
              Non
            </Button>
          </>
        ) : (
          <button type="button" className="rv-lien" onClick={() => choisir(o, "nouveau")}>
            {vue === "pris" ? "Ne plus le prendre" : "Le remettre dans la liste"}
          </button>
        )}
      </div>
    </li>
  );
}

/** « Objets à mettre en vente » : chercher sur Temu, regarder, prendre, puis envoyer les photos à Gemini. */
export function Atelier({ objets, prompt, idees, horsSujet, anciennes }: { objets: Objet[]; prompt: string; idees: { pour: string; liste: Idee[] }[]; horsSujet: number; anciennes: string[] }) {
  const [vue, setVue] = useState<Vue>("choisir");
  /** Les mots des dernières recherches : la liste ne montre qu'elles, jusqu'à « Tout voir ». */
  const [mots, setMots] = useState<string[] | null>(null);
  const [montres, setMontres] = useState(PAR_PAGE);
  /** Ce que vous venez de toucher, avant même que Vendia l'ait enregistré. */
  const [choix, setChoix] = useState<Map<string, Statut>>(new Map());
  const [, start] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  const poser = (id: string, s: Statut) => setChoix((m) => new Map(m).set(id, s));
  const choisir = (o: Objet, s: Statut) => {
    const avant = choix.get(o.id) ?? o.statut;
    const enregistrer = (v: Statut, retour: Statut) =>
      start(async () => {
        setErreur(null);
        poser(o.id, v);
        const r = await setSourcingStatus(o.id, v).catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }));
        if (r.error) {
          poser(o.id, retour);
          setErreur(r.error);
        }
      });
    enregistrer(s, avant);
    if (s !== "garde") dire(s === "ecarte" ? "Écarté." : "Remis dans la liste.", () => enregistrer(avant, s));
  };
  const trouves = useCallback((m: string[]) => {
    setMots(m);
    setVue("choisir");
    setMontres(PAR_PAGE);
  }, []);

  const tous = objets.map((o) => (choix.has(o.id) ? { ...o, statut: choix.get(o.id)! } : o));
  const filtre = mots && new Set(mots.map((m) => m.toLowerCase()));
  const deCeMot = tous.filter((o) => !filtre || filtre.has((o.recherche ?? "").toLowerCase()));
  const liste = classer((vue === "choisir" ? deCeMot : tous).filter((o) => vueDe(o.statut) === vue));
  const recherches = [...new Set(tous.flatMap((o) => (o.statut === "nouveau" && o.recherche ? [o.recherche] : [])))];
  const aEnvoyer = tous.filter((o) => vueDe(o.statut) === "pris" && !o.image && o.photo);
  const pris = tous.filter((o) => vueDe(o.statut) === "pris").length;

  return (
    <>
      <RelevePrix />
      <Recherche idees={idees} aTrier={objets.filter((o) => !o.trie).length} onTrouves={trouves} />

      {tous.length ? (
        <section className="ds-liste" aria-label="Objets trouvés">
          <div className="ds-filtres">
            <div className="rv-puces" role="group" aria-label="Montrer">
              {VUES.map((v) => (
                <button
                  key={v.cle}
                  type="button"
                  className="rv-puce"
                  data-on={vue === v.cle || undefined}
                  aria-pressed={vue === v.cle}
                  onClick={() => {
                    setVue(v.cle);
                    setMontres(PAR_PAGE);
                  }}
                >
                  {v.nom} <small>{(v.cle === "choisir" ? deCeMot : tous).filter((o) => vueDe(o.statut) === v.cle).length}</small>
                </button>
              ))}
            </div>
            {vue === "choisir" && (recherches.length > 1 || mots) ? (
              <label>
                Recherche
                <select value={mots?.length === 1 ? mots[0] : mots ? "dernieres" : ""} onChange={(e) => setMots(e.target.value === "dernieres" ? mots : e.target.value ? [e.target.value] : null)}>
                  <option value="">Toutes</option>
                  {mots && mots.length > 1 ? <option value="dernieres">Les dernières</option> : null}
                  {recherches.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          {erreur ? (
            <p role="alert" className="ds-note text-danger">
              {erreur}
            </p>
          ) : null}
          {liste.length ? (
            <ul className="ds-grille">
              {liste.slice(0, montres).map((o) => (
                <Carte key={o.id} o={o} vue={vue} choisir={choisir} />
              ))}
            </ul>
          ) : (
            <p className="ds-vide">{vue === "choisir" ? "Rien à choisir ici. Lancez une recherche au-dessus." : vue === "pris" ? "Touchez « Je le prends » sur un objet : il arrive ici." : "Aucun objet écarté."}</p>
          )}
          {liste.length > montres ? (
            <Button className="mx-auto" onClick={() => setMontres(montres + PAR_PAGE)}>
              En voir plus ({liste.length - montres})
            </Button>
          ) : null}
        </section>
      ) : (
        <p className="ds-vide">Vos objets arriveront ici, avec leur vraie photo et ce qu’ils vous coûtent.</p>
      )}

      {horsSujet || anciennes.length ? (
        <div className="ds-apart">
          {horsSujet ? <p className="ds-note">{plural(horsSujet, "objet(s) sans rapport avec vos recherches")}, mis de côté.</p> : null}
          {anciennes.length ? (
            <p className="ds-note">
              {plural(anciennes.length, "ancienne(s) idée(s) sans photo")}.{" "}
              <button
                type="button"
                className="rv-lien"
                onClick={() =>
                  start(async () => {
                    const r = await deleteSourcing(anciennes);
                    if (r.error) setErreur(r.error);
                  })
                }
              >
                Les effacer
              </button>
            </p>
          ) : null}
        </div>
      ) : null}

      {pris ? (
        <div className="ds-barre">
          <p>
            <b>{plural(pris, "objet(s) pris")}</b>
            {aEnvoyer.length ? `, ${plural(aEnvoyer.length, "photo(s) à envoyer à Gemini")}` : ""}
          </p>
          <EnvoiGemini objets={aEnvoyer.map((o) => ({ id: o.id, nom: o.nom }))} prompt={prompt} />
          <Link href="/recherche/mise-en-vente" className="rv-lien">
            Voir la mise en vente
          </Link>
        </div>
      ) : null}
    </>
  );
}
