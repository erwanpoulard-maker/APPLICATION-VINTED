"use client";

import { useState } from "react";
import Link from "next/link";
import { Case, useRelire } from "@/components/revers/case";
import { Vendu } from "@/components/revers/vendu";
import { cn } from "@/components/ui/cn";
import { formatCents } from "@/lib/money";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";

/** Une ligne d'argent : un article en vente à son prix, ou vendu pour la somme reçue. */
export interface LigneArgent extends Pick<Piece, "id" | "code" | "numero" | "titre" | "taille" | "prix" | "achat" | "etape" | "img"> {
  etat: string;
  quand: string;
}

const FILTRES = [
  { cle: "tous", nom: "Tout" },
  { cle: "vente", nom: "En vente" },
  { cle: "vendu", nom: "Vendus" },
] as const;

const somme = (l: LigneArgent[]) => l.reduce((s, x) => s + (x.prix ?? 0), 0);
const montant = (c: number | null) => (c == null ? "–" : formatCents(c, { round: true }));

/** Ce qui est en vente et ce qui est vendu, dans un seul tableau. */
export function Registre({ enVente, vendus, mois }: { enVente: LigneArgent[]; vendus: LigneArgent[]; mois: string }) {
  const [filtre, setFiltre] = useState<(typeof FILTRES)[number]["cle"]>("tous");
  const [vend, setVend] = useState<LigneArgent | null>(null);
  const apres = useRelire();
  const nombre = { tous: enVente.length + vendus.length, vente: enVente.length, vendu: vendus.length };

  return (
    <section aria-label="Articles en vente et vendus" className="flex min-w-0 flex-col gap-3">
      <div className="rv-filtres" role="group" aria-label="Filtrer">
        {FILTRES.map((f) => (
          <button key={f.cle} type="button" aria-pressed={f.cle === filtre} onClick={() => setFiltre(f.cle)}>
            {f.nom} <span>{nombre[f.cle]}</span>
          </button>
        ))}
      </div>
      <table className="rv-registre">
        <thead>
          <tr>
            <th>N°</th>
            <th>Article</th>
            <th>Étape</th>
            <th>Date</th>
            <th>Acheté</th>
            <th className="rv-somme">Prix</th>
            <th className="rv-somme">Bénéfice</th>
          </tr>
        </thead>
        {filtre !== "vendu" ? (
          <Groupe
            titre="En vente"
            note={enVente.length ? `${plural(enVente.length, "article(s)")}, ${montant(somme(enVente))} en tout` : ""}
            vide={
              <>
                Rien en vente pour l’instant. Quand une annonce est en ligne sur Vinted, notez-le depuis <Link href="/articles">vos articles</Link>.
              </>
            }
            lignes={enVente}
            apres={apres}
            onVendu={setVend}
          />
        ) : null}
        {filtre !== "vente" ? (
          <Groupe
            titre={`Vendus en ${mois}`}
            note={vendus.length ? `${plural(vendus.length, "vente(s)")}, ${montant(somme(vendus))} encaissés` : ""}
            vide={`Aucune vente en ${mois}.`}
            lignes={vendus}
            apres={apres}
          />
        ) : null}
      </table>
      {vend ? <Vendu article={vend} onClose={() => setVend(null)} /> : null}
    </section>
  );
}

function Groupe({
  titre,
  note,
  vide,
  lignes,
  apres,
  onVendu,
}: {
  titre: string;
  note: string;
  vide: React.ReactNode;
  lignes: LigneArgent[];
  apres: () => void;
  onVendu?: (l: LigneArgent) => void;
}) {
  return (
    <tbody>
      <tr className="rv-jour">
        <th colSpan={7} scope="rowgroup">
          {titre} <span>{note}</span>
        </th>
      </tr>
      {lignes.length ? (
        lignes.map((l) => <Ligne key={l.id} l={l} apres={apres} onVendu={onVendu} />)
      ) : (
        <tr className="rv-aucun">
          <td colSpan={7}>{vide}</td>
        </tr>
      )}
    </tbody>
  );
}

function Ligne({ l, apres, onVendu }: { l: LigneArgent; apres: () => void; onVendu?: (l: LigneArgent) => void }) {
  const benefice = l.prix != null && l.achat != null ? l.prix - l.achat : null;
  return (
    <tr>
      <td className="rv-no rv-num">{l.numero ?? "–"}</td>
      <td className="rv-ti">
        <Link href={`/articles/${encodeURIComponent(l.code)}`}>{l.titre}</Link>
      </td>
      <td className="rv-st">
        <span>
          <i className="rv-coin" data-st={l.etape} aria-hidden="true" />
          {l.etat}
        </span>
        {onVendu ? (
          <button type="button" className="rv-petit" onClick={() => onVendu(l)}>
            C’est vendu
          </button>
        ) : null}
      </td>
      <td className="rv-quand">{l.quand}</td>
      <Case p={l} champ="achat" classe="rv-ac" apres={apres} />
      <td className="rv-pr rv-somme rv-num">{montant(l.prix)}</td>
      <td
        className={cn("rv-be rv-somme rv-num", benefice != null && benefice < 0 && "text-danger")}
        data-prevu={onVendu ? "" : undefined}
        title={onVendu && benefice != null ? "Si l’article part à ce prix" : undefined}
      >
        {montant(benefice)}
      </td>
    </tr>
  );
}
