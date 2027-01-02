"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useInterne } from "@/components/acces/contexte";
import { useEnvoi } from "@/components/extension/envoi-vinted";
import { useExtension } from "@/components/extension/use-extension";
import { dire } from "@/components/ui/toast";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { useSupprimer } from "./supprimer";
import { avecCodes } from "./vue";

/** Peut partir en brouillon : pas encore en ligne, avec au moins une photo (sans photo, Vinted n'enregistre rien). */
const envoyable = (p: Piece) => (p.etape === "finir" || p.etape === "pret") && !p.manque.includes("photos");

/**
 * La ligne au-dessus du tableau : tout cocher d'un coup, puis envoyer sur Vinted, modifier ou supprimer ensemble.
 * Elle reste visible quand on descend dans la liste.
 */
export function Selection({
  proposes,
  libelle,
  choisis,
  deja,
  choisir,
}: {
  /** Ceux que « Tout sélectionner » coche. */
  proposes: Piece[];
  libelle: string;
  choisis: Piece[];
  /** Les articles (par code) qui ont déjà leur brouillon sur Vinted. */
  deja: ReadonlySet<string>;
  choisir: (pieces: readonly Piece[]) => void;
}) {
  const interne = useInterne();
  const router = useRouter();
  const ext = useExtension();
  const envoi = useEnvoi();
  const { supprimer, enCours } = useSupprimer();
  const cochees = new Set(choisis);
  const tout = proposes.length > 0 && proposes.every((p) => cochees.has(p));
  const partants = choisis.filter(envoyable);
  const pasEnLigne = choisis.filter((p) => p.etape === "finir" || p.etape === "pret");
  const incomplets = partants.filter((p) => p.etape === "finir").length;
  const sansPhoto = pasEnLigne.length - partants.length;
  const refaits = partants.filter((p) => deja.has(p.code)).length;
  const precisions = [
    incomplets ? `${plural(incomplets, "article(s)")} à compléter : Vinted gardera un brouillon à finir` : null,
    sansPhoto ? `${sansPhoto} sans photo ${sansPhoto > 1 ? "restent" : "reste"} ici` : null,
    refaits ? `${refaits} ${refaits > 1 ? "ont" : "a"} déjà un brouillon sur Vinted` : null,
  ].filter(Boolean);

  const envoyer = () => {
    const codes = partants.map((p) => p.code);
    // Téléphone, autre navigateur ou extension absente : « À publier » dit quoi faire, les articles y sont déjà cochés.
    if (ext.kind !== "ok" && ext.kind !== "outdated") return router.push(avecCodes("/publication", codes));
    void envoi.lancer(partants.map(({ code, titre }) => ({ code, titre }))).then((parti) => {
      if (!parti) return dire("L’extension n’a pas répondu. Rechargez la page, puis réessayez.");
      choisir([]);
      dire(`${plural(codes.length, "brouillon(s)")} en route. Gardez Vendia ouvert, Vinted se remplit tout seul.`);
    });
  };

  return (
    <div className="rv-selection" data-on={choisis.length > 0 || undefined} role="group" aria-label="Agir sur plusieurs articles">
      <label>
        <input
          type="checkbox"
          checked={tout}
          disabled={!proposes.length && !choisis.length}
          ref={(el) => {
            if (el) el.indeterminate = !tout && choisis.length > 0;
          }}
          onChange={() => choisir(tout || !proposes.length ? [] : proposes)}
        />
        {choisis.length ? plural(choisis.length, "article(s) choisi(s)") : libelle}
      </label>
      {choisis.length ? (
        <>
          {partants.length ? (
            envoi.enCours ? (
              <Link href="/publication" className="rv-lien">
                Une série est déjà en cours, la suivre
              </Link>
            ) : (
              <button type="button" className="rv-btn rv-k rv-revers" disabled={ext.kind === "checking"} onClick={envoyer}>
                {partants.length < choisis.length ? `Envoyer ${partants.length} sur Vinted` : "Envoyer sur Vinted"}
              </button>
            )
          ) : null}
          <Link href={avecCodes("/articles/en-lot", choisis.map((p) => p.code))} className="rv-lien">
            Modifier ensemble
          </Link>
          {interne ? (
            <Link href={avecCodes("/articles/mannequin", choisis.map((p) => p.code))} className="rv-lien">
              Photos mannequin
            </Link>
          ) : null}
          <button type="button" className="rv-lien" disabled={enCours} onClick={() => supprimer(choisis.map((p) => ({ id: p.id, enVente: p.etape === "vente" })), () => choisir([]))}>
            Supprimer
          </button>
          <button type="button" className="rv-lien ml-auto" onClick={() => choisir([])}>
            Tout désélectionner
          </button>
          {precisions.length ? <p>{precisions.join(". ")}.</p> : null}
        </>
      ) : (
        <span>Cochez des articles pour les envoyer sur Vinted, les modifier ou les supprimer ensemble.</span>
      )}
    </div>
  );
}
