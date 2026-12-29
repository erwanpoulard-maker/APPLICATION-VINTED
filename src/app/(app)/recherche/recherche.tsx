"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BesoinExtension } from "@/components/extension/besoin";
import { useExtension } from "@/components/extension/use-extension";
import { Button } from "@/components/ui/button";
import { askExtension } from "@/lib/extension/bridge";
import { formatCents } from "@/lib/money";
import type { Piste } from "@/lib/sourcing/equipe";
import { poster, useChasse, type Chasse } from "@/lib/sourcing/session";
import { plural } from "@/lib/text/plural";
import { meilleursDe } from "./actions";
import { etudier } from "./etude";

const PAUSES: Record<string, string> = {
  verification: "Temu vous demande une vérification. Faites-la dans son onglet : la recherche continue ensuite toute seule. Vendia ne la fait jamais à votre place.",
  connexion: "Temu vous demande de vous connecter. Faites-le dans son onglet : la recherche continue ensuite.",
  ailleurs: "L’onglet de Temu est parti sur une autre page. Touchez « Continuer » dans cet onglet.",
  vide: "Temu ne montre aucun objet pour ces mots. Regardez son onglet, ou arrêtez et essayez d’autres mots.",
};
const PAR_LOT = 200;
const PAR_TRI = 20;
/** L'équipe étudie les trois meilleurs objets d'une recherche approfondie. */
const ETUDES = 3;

interface Resultat {
  pistes: (Piste & { achatMaxiCents: number | null })[];
  ecartees: { nom: string; raison: string }[];
  iaCents: number;
}
export interface Idee {
  nom: string;
  mots: string;
  enSaison: boolean;
}

const eur = (e: number | null) => (e == null ? "?" : formatCents(Math.round(e * 100), { round: true }));
const enListe = (mots: string) => mots.split(/[,;\n]/).map((m) => m.replace(/\s+/g, " ").trim()).filter((m) => m.length > 1);

function Avancee({ chasse, vif, arreter }: { chasse: Chasse; vif: boolean; arreter: () => void }) {
  return (
    <div className="ds-suivi" role="status">
      <p>
        {chasse.etat === "en_cours" ? (
          <>
            <span className="rv-tourne" />
            Temu : « {chasse.recherches[chasse.i]?.nom} » ({chasse.i + 1} sur {chasse.recherches.length}), {plural(chasse.total, "objet(s) vu(s)")}.
          </>
        ) : chasse.etat === "pause" ? (
          (PAUSES[chasse.raison] ?? PAUSES.vide)
        ) : (
          <>
            {chasse.raison === "onglet" ? "L’onglet de Temu a été fermé. " : ""}
            {plural(chasse.total, "objet(s) vu(s) sur Temu")}.
          </>
        )}
      </p>
      {vif ? (
        <button type="button" className="rv-lien" onClick={arreter}>
          Arrêter
        </button>
      ) : null}
    </div>
  );
}

/** Ce que le chasseur rapporte, avec ses preuves à vérifier d'un clic. */
function Pistes({ r }: { r: Resultat }) {
  return (
    <details className="ds-pistes" open>
      <summary className="rv-lien">Ce que votre chasseur a trouvé ({r.pistes.length})</summary>
      {r.pistes.length ? (
        <ul>
          {r.pistes.map((p) => (
            <li key={p.mots}>
              <b>{p.nom}</b>
              <span>
                Se revend {eur(p.bas_eur)} à {eur(p.haut_eur)}, le plus souvent {eur(p.juste_eur)}.{" "}
                {p.achatMaxiCents != null ? `À ne pas payer plus de ${formatCents(p.achatMaxiCents, { round: true })} sur Temu.` : "Trop bas pour gagner quelque chose après les frais."}
              </span>
              <span>{p.pourquoi}</span>
              <small>
                {p.preuves.map((x, i) => (
                  <a key={x.lien} href={x.lien} target="_blank" rel="noreferrer" title={x.fait}>
                    Preuve {i + 1}
                  </a>
                ))}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p>Rien d’assez solide pour ces mots. Essayez un objet plus précis.</p>
      )}
      {r.ecartees.length ? <p className="ds-note">Écartés : {r.ecartees.map((e) => `${e.nom} (${e.raison})`).join(" ; ")}.</p> : null}
    </details>
  );
}

/**
 * « Chercher sur Temu » : l'extension ouvre Temu devant vous et note ce que ses pages montrent.
 * « Recherche approfondie » : le chasseur trouve d'abord ce qui se revend, puis l'équipe étudie les meilleurs.
 */
export function Recherche({ idees, aTrier, onTrouves }: { idees: { pour: string; liste: Idee[] }[]; aTrier: number; onTrouves: (mots: string[]) => void }) {
  const router = useRouter();
  const ext = useExtension();
  const { session: chasse, montree, vif, lancer, arreter } = useChasse();
  const [mots, setMots] = useState("");
  const [travail, setTravail] = useState<string | null>(null);
  const [bilan, setBilan] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  /** Recherche approfondie en cours : les mots à étudier une fois les objets ramenés, et ce qui est déjà dépensé. */
  const suite = useRef<{ mots: string[]; iaCents: number } | null>(null);

  const finir = useCallback(
    async (recherche: Chasse | null, reste: number) => {
      const r = await askExtension<{ type: string; products?: { id: string }[] }>({ type: "temu-get" }, ["temu"], 2500);
      const trouves = r?.products ?? [];
      let ajoutes = 0;
      let ia = 0;
      for (let i = 0; i < trouves.length; i += PAR_LOT) {
        const lot = trouves.slice(i, i + PAR_LOT);
        setTravail(`Vendia range ${plural(trouves.length, "objet(s)")}…`);
        ajoutes += (await poster<{ ajoutes: number }>("/api/recherche/produits", { products: lot })).ajoutes;
        await askExtension({ type: "temu-done", ids: lot.map((p) => p.id) }, ["temu-done"], 2000);
      }
      if (trouves.length) {
        router.refresh();
        if (recherche) onTrouves(recherche.recherches.map((x) => x.mots));
      }
      for (let vus = trouves.length || reste ? PAR_TRI : 0; vus >= PAR_TRI; ) {
        setTravail("Vendia regarde chaque photo et met de côté ce qui n’a rien à voir…");
        const t = await poster<{ tries: number; iaCents: number }>("/api/recherche/trier", {});
        vus = t.tries;
        ia += t.iaCents;
        if (t.tries) router.refresh();
      }
      if (trouves.length) {
        const coupee = recherche?.raison === "onglet" ? "L’onglet de Temu a été fermé avant la fin. " : "";
        setBilan(coupee + (ajoutes ? `${ajoutes > 1 ? `${ajoutes} nouveaux objets rangés` : "Un nouvel objet rangé"} ci-dessous.` : "Vous aviez déjà tous ces objets. Leurs prix sont à jour."));
      }
      const s = suite.current;
      if (!s || !recherche || recherche.etat === "pause") return;
      suite.current = null;
      ia += s.iaCents;
      const choisis = await meilleursDe(s.mots, ETUDES);
      for (const [i, o] of choisis.entries()) {
        ia += await etudier(o.id, (quoi) => setTravail(`Étude ${i + 1} sur ${choisis.length}, « ${o.nom} » : ${quoi}…`));
        router.refresh();
      }
      setBilan(`${choisis.length ? `${plural(choisis.length, "objet(s) étudié(s)")} : leur avis est en tête de liste.` : "Aucun objet assez bon pour mériter une étude."} L’IA a coûté environ ${formatCents(Math.max(1, Math.round(ia)))}.`);
    },
    [router, onTrouves],
  );

  // La recherche vient de finir, ou il reste des objets notés à la main sur Temu : on les range. Un seul onglet Vendia s'en charge.
  const cle = chasse ? `${chasse.id} ${chasse.etat}` : "";
  const derniere = useRef({ chasse, aTrier });
  useEffect(() => {
    derniere.current = { chasse, aTrier };
  });
  useEffect(() => {
    if (ext.kind !== "ok" || cle.endsWith("en_cours")) return;
    void navigator.locks.request("vendia-objets", { ifAvailable: true }, async (verrou) => {
      if (!verrou) return;
      try {
        await finir(derniere.current.chasse, derniere.current.aTrier);
      } catch (e) {
        setErreur(e instanceof Error ? e.message : "Ça n’a pas marché, réessayez.");
      } finally {
        setTravail(null);
      }
    });
  }, [ext.kind, cle, finir]);

  const mener = async (geste: () => Promise<void>) => {
    setErreur(null);
    setBilan(null);
    try {
      await geste();
    } catch (e) {
      suite.current = null;
      setErreur(e instanceof Error ? e.message : "Ça n’a pas marché, réessayez.");
    } finally {
      setTravail(null);
    }
  };
  const chercher = () => mener(() => lancer({ recherches: enListe(mots).map((m) => ({ mots: m, nom: m })) }));
  const approfondir = () =>
    mener(async () => {
      setResultat(null);
      setTravail("Votre chasseur cherche ce qui se revend vraiment en France. Une à trois minutes…");
      const r = await poster<Resultat>("/api/recherche/chasseur", { mots });
      setResultat(r);
      if (!r.pistes.length) return setBilan(`L’IA a coûté environ ${formatCents(Math.max(1, Math.round(r.iaCents)))}.`);
      suite.current = { mots: r.pistes.map((p) => p.mots), iaCents: r.iaCents };
      await lancer({ recherches: r.pistes.map((p) => ({ mots: p.mots, nom: p.nom })) });
    });

  const choisis = enListe(mots);
  const basculer = (m: string) => setMots((choisis.includes(m) ? choisis.filter((x) => x !== m) : [...choisis, m]).join(", "));
  const pris = travail != null || vif;
  const possible = ext.kind === "ok";

  return (
    <section className="ds-chercher" aria-label="Chercher sur Temu">
      {ext.kind === "ok" || ext.kind === "checking" ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void chercher();
            }}
          >
            <label htmlFor="ds-mots">Quel objet cherchez-vous ?</label>
            <input id="ds-mots" value={mots} onChange={(e) => setMots(e.target.value)} placeholder="manteau long en laine femme" autoComplete="off" maxLength={400} />
            <div className="ds-boutons">
              <Button type="submit" variant="primary" disabled={pris || !possible || !choisis.length}>
                Chercher sur Temu
              </Button>
              <Button disabled={pris || !possible || !choisis.length} type="button" onClick={() => void approfondir()}>
                Recherche approfondie
              </Button>
            </div>
          </form>
          <p className="ds-note">
            La recherche approfondie met votre équipe d’agents au travail : ils trouvent ce qui se revend vraiment en France, puis étudient les {ETUDES} meilleurs objets. Comptez quelques minutes, page ouverte. Le coût de l’IA s’affiche à la fin.
          </p>
          <details className="ds-idees">
            <summary className="rv-lien">Des idées de vêtements</summary>
            {idees.map((g) => (
              <div key={g.pour} className="rv-puces">
                <span>{g.pour}</span>
                {g.liste.map((i) => (
                  <button key={i.mots} type="button" className="rv-puce" data-on={choisis.includes(i.mots) || undefined} aria-pressed={choisis.includes(i.mots)} onClick={() => basculer(i.mots)}>
                    {i.nom}
                    {i.enSaison ? <small>de saison</small> : null}
                  </button>
                ))}
              </div>
            ))}
          </details>
        </>
      ) : (
        <BesoinExtension ext={ext} geste="La recherche sur Temu" ici="Ici, vous pouvez trier et choisir." />
      )}
      {montree && !travail && (vif || !bilan) ? <Avancee chasse={montree} vif={vif} arreter={arreter} /> : null}
      {travail ? (
        <p className="ds-suivi" role="status">
          <span className="rv-tourne" />
          {travail}
        </p>
      ) : bilan ? (
        <p className="ds-suivi" role="status">
          {bilan}
        </p>
      ) : null}
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
      {resultat ? <Pistes r={resultat} /> : null}
    </section>
  );
}
