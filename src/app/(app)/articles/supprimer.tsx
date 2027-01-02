"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { dire } from "@/components/ui/toast";
import { plural } from "@/lib/text/plural";
import { reprendreArticles, supprimerArticles, type Retrait } from "./supprimer-actions";
import { derniereListe } from "./vue";

interface ASupprimer {
  id: string;
  enVente: boolean;
}
const COUPE: Retrait = { error: "Connexion perdue : rien n’a changé." };

/** Supprime des articles, le dit, et propose de revenir en arrière. Vrai si c'est fait. */
export function useSupprimer() {
  const router = useRouter();
  const [enCours, start] = useTransition();
  const supprimer = (articles: ASupprimer[], apres?: () => void) =>
    start(async () => {
      const r = await supprimerArticles(articles.map((a) => a.id)).catch(() => COUPE);
      if (r.error || !r.ids) return dire(r.error ?? COUPE.error!);
      const ids = r.ids;
      const surVinted = articles.some((a) => a.enVente && ids.includes(a.id));
      dire(`${plural(ids.length, "article(s) supprimé(s)")}.${surVinted ? " Retirez aussi l’annonce sur Vinted." : ""}`, () => {
        void reprendreArticles(ids)
          .catch(() => COUPE)
          .then((x) => (x.error ? dire(x.error) : router.refresh()));
      });
      apres?.();
    });
  return { supprimer, enCours };
}

/** En bas de la fiche : l'article part dans « Articles supprimés », on revient à la liste. */
export function SupprimerArticle({ itemId, enVente }: { itemId: string; enVente: boolean }) {
  const router = useRouter();
  const { supprimer, enCours } = useSupprimer();
  return (
    <button
      type="button"
      className="rv-lien text-danger"
      disabled={enCours}
      onClick={() => supprimer([{ id: itemId, enVente }], () => router.push(derniereListe()))}
    >
      {enCours ? "Un instant" : "Supprimer l’article"}
    </button>
  );
}
