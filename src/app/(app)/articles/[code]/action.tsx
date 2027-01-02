"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Vendu, type AVendre } from "@/components/revers/vendu";
import { dire } from "@/components/ui/toast";
import type { ItemStatus } from "@/lib/domain/status";
import { direManque, etapeDe } from "@/lib/revers/etapes";
import { aRepondre } from "@/lib/revers/questions";
import { moveItem } from "../status-actions";

const NOTE: Partial<Record<ItemStatus, string>> = {
  publie: "Noté : en vente. Rien n’a changé sur Vinted.",
  expedie: "Noté : expédié.",
  pret: "Noté : de retour en préparation.",
  vendu: "Noté : à expédier.",
};

/** Le mot du bouton : « Remplir le prix », « Ajouter des photos ». */
function remplir(manque: readonly string[]): string {
  const photos = manque.some((m) => m.startsWith("photos"));
  if (manque.length > (photos ? 1 : 2)) return "Compléter cet article";
  return photos ? "Ajouter des photos" : `Remplir ${direManque(manque)}`;
}

/** La barre du bas de la fiche : la seule chose à faire maintenant, en gros. */
export function Action({ code, statut, manque, article }: { code: string; statut: ItemStatus; manque: string[]; article: AVendre }) {
  const router = useRouter();
  const [vend, setVend] = useState(false);
  const [pending, start] = useTransition();
  const etape = etapeDe(statut);
  const fiche = `/articles/${encodeURIComponent(code)}`;
  // Le prix se tape déjà plus haut sur la fiche : pas besoin d'un deuxième chemin s'il ne manque que lui.
  const seulementLePrix = manque.length === 1 && manque[0] === "prix";
  const aller = (to: ItemStatus, retour?: ItemStatus) =>
    start(async () => {
      const r = await moveItem(article.id, to);
      if (r.error) return dire(r.error);
      dire(NOTE[to] ?? "Enregistré", retour ? () => aller(retour) : undefined);
      router.refresh();
    });

  return (
    <div className="rv-action">
      {etape === "finir" && manque.length && !seulementLePrix ? (
        aRepondre(manque).length ? (
          <Link className="rv-btn rv-k rv-revers" href={`/articles/finir?d=${encodeURIComponent(code)}`}>
            {remplir(manque)}
          </Link>
        ) : (
          <Link className="rv-btn rv-k rv-revers" href={`${fiche}/modifier`}>
            {remplir(manque)}
          </Link>
        )
      ) : null}
      {etape === "pret" ? (
        <>
          <a className="rv-btn rv-k rv-revers" href="#vinted">
            Préparer sur Vinted
          </a>
          <button type="button" className="rv-lien" disabled={pending} onClick={() => aller("publie", "pret")}>
            Déjà en ligne
          </button>
        </>
      ) : null}
      {etape === "vente" ? (
        <>
          <button type="button" className="rv-btn rv-k rv-revers" onClick={() => setVend(true)}>
            C’est vendu
          </button>
          <button type="button" className="rv-lien" disabled={pending} onClick={() => aller("pret", "publie")} title="Ne change rien sur Vinted">
            Plus en ligne
          </button>
        </>
      ) : null}
      {statut === "vendu" ? (
        <>
          <button type="button" className="rv-btn rv-k rv-revers" disabled={pending} onClick={() => aller("expedie", "vendu")}>
            Colis déposé
          </button>
          <button type="button" className="rv-lien" disabled={pending} onClick={() => aller("publie")}>
            Annuler la vente
          </button>
        </>
      ) : null}
      {statut === "expedie" ? (
        <button type="button" className="rv-lien" disabled={pending} onClick={() => aller("vendu")}>
          Pas encore expédié
        </button>
      ) : null}
      <Link className="rv-lien ml-auto" href={`${fiche}/modifier`}>
        Modifier<span className="max-md:hidden"> la fiche</span>
      </Link>
      {vend ? <Vendu article={article} onClose={() => setVend(false)} /> : null}
    </div>
  );
}
