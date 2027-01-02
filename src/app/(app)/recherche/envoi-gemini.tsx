"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BesoinExtension } from "@/components/extension/besoin";
import { useExtension } from "@/components/extension/use-extension";
import { Button, ButtonLink } from "@/components/ui/button";
import { useEnvoi, type Envoi } from "@/lib/sourcing/session";
import { plural } from "@/lib/text/plural";

/** À envoyer : la photo Temu d'un objet, ou (source « photo ») une de vos photos. */
export interface AEnvoyer {
  id: string;
  nom: string;
  source?: "photo" | "mannequin";
  /** Photo mannequin : vos photos à joindre (avant, arrière) et le texte de cet article. */
  photos?: string[];
  texte?: string;
}
/** L'extension en prend cinquante à la fois. */
const PAR_ENVOI = 50;

const PAUSES: Record<string, string> = {
  connexion: "Gemini vous demande de vous connecter. Faites-le dans son onglet, puis touchez « Réessayer ».",
  illisible: "Vendia ne reconnaît pas la page de Gemini. Regardez son onglet : s’il vous demande quelque chose, faites-le, puis touchez « Réessayer ».",
  photo: "Gemini n’a pas pris la photo. Touchez « Réessayer » dans son onglet.",
  prompt: "Gemini n’a pas pris votre prompt. Touchez « Réessayer » dans son onglet.",
  sans_image: "Gemini a répondu sans image : lisez sa réponse dans son onglet. Pour changer votre prompt, arrêtez, puis renvoyez.",
  lent: "Gemini met plus de temps que d’habitude. Regardez son onglet.",
  vendia: "L’image n’a pas pu être rangée dans Vendia. Touchez « Réessayer » dans l’onglet de Gemini.",
};

function Suivi({ envoi, vif, arreter }: { envoi: Envoi; vif: boolean; arreter: () => void }) {
  const faits = envoi.objets.filter((o) => o.etat === "fait").length;
  const rates = envoi.objets.filter((o) => o.etat === "refusee" || o.etat === "sans_image");
  return (
    <div className="ds-suivi" role="status">
      <p>
        {envoi.etat === "en_cours" ? (
          <>
            <span className="rv-tourne" />
            Gemini travaille sur « {envoi.objets[envoi.i]?.nom} » ({envoi.i + 1} sur {envoi.objets.length}).
          </>
        ) : envoi.etat === "pause" ? (
          (PAUSES[envoi.raison] ?? PAUSES.illisible)
        ) : (
          <>
            {envoi.raison === "onglet" ? "L’onglet de Gemini a été fermé. " : ""}
            {faits ? `${plural(faits, "image(s) rangée(s)")} dans Vendia.` : "Aucune image rangée."}
          </>
        )}
      </p>
      {rates.length ? (
        <ul>
          {rates.map((o) => (
            <li key={o.id}>
              <b>{o.nom}</b> : {o.etat === "sans_image" ? "Gemini n’a pas rendu d’image." : `image écartée, ${o.raison || "l’article n’est plus le même"}.`}
            </li>
          ))}
        </ul>
      ) : null}
      {vif ? (
        <button type="button" className="rv-lien" onClick={arreter}>
          Arrêter
        </button>
      ) : null}
    </div>
  );
}

/**
 * « Envoyer à Gemini » : un onglet Gemini s'ouvre devant vous, sur votre compte. La vraie photo et votre prompt
 * y sont collés, et l'image créée revient se ranger ici. Rien d'autre n'est envoyé.
 */
export function EnvoiGemini({ objets, prompt, libelle = "Envoyer à Gemini", geste = "L’envoi automatique", variante = "primary", aLaMain = "/recherche/prompt#a-la-main", pour, page }: {
  objets: AEnvoyer[];
  prompt: string;
  libelle?: string;
  /** Ce que l'extension fait ici, pour dire pourquoi le bouton manque sur le téléphone. */
  geste?: string;
  variante?: "primary" | "secondary";
  /** Où le faire soi-même quand l'extension n'est pas là ; null : c'est déjà juste en dessous. */
  aLaMain?: string | null;
  /** Ne raconter que l'envoi de ceux-là, quand la page a deux boutons. */
  pour?: string[];
  /** La page où revenir à la fin. */
  page?: string;
}) {
  const router = useRouter();
  const ext = useExtension();
  const { session, montree, vif, lancer, arreter } = useEnvoi();
  const racontee = montree && (!pour || montree.objets.some((o) => pour.includes(o.id))) ? montree : null;
  const [erreur, setErreur] = useState<string | null>(null);
  const lot = objets.slice(0, PAR_ENVOI);

  // Chaque image rangée apparaît dans la page.
  const cle = session ? `${session.id} ${session.etat} ${session.objets.filter((o) => o.etat !== "attente").length}` : null;
  const avant = useRef<string | null>(null);
  useEffect(() => {
    if (cle && avant.current && cle !== avant.current) router.refresh();
    if (cle) avant.current = cle;
  }, [cle, router]);

  const envoyer = async () => {
    setErreur(null);
    try {
      await lancer({ objets: lot, prompt, page });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Ça n’a pas marché, réessayez.");
    }
  };

  return (
    <>
      {!lot.length || vif ? null : !prompt.trim() ? (
        <ButtonLink className="w-fit" href="/recherche/prompt" variant={variante}>
          Écrire mon prompt
        </ButtonLink>
      ) : ext.kind === "ok" || ext.kind === "checking" ? (
        <Button className="w-fit" variant={variante} disabled={ext.kind === "checking"} onClick={() => void envoyer()}>
          {libelle}
          {objets.length > 1 ? ` (${objets.length > lot.length ? `${lot.length} sur ${objets.length}` : lot.length})` : ""}
        </Button>
      ) : (
        <div className="grid gap-1">
          <BesoinExtension ext={ext} geste={geste} />
          {aLaMain ? (
            <Link href={aLaMain} className="rv-lien w-fit">
              Le faire à la main
            </Link>
          ) : null}
        </div>
      )}
      {racontee ? <Suivi envoi={racontee} vif={vif} arreter={arreter} /> : null}
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
    </>
  );
}
