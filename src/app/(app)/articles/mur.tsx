"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Vetement } from "@/components/revers/vetement";
import { cn } from "@/components/ui/cn";
import { dire } from "@/components/ui/toast";
import { formatCents } from "@/lib/money";
import { STATUS_STYLES } from "@/lib/domain/status";
import { teinte } from "@/lib/revers/champs";
import { direManque, ETAPES, type Etape } from "@/lib/revers/etapes";
import { nomBac, type Piece } from "@/lib/revers/piece";
import { saisir, type Champ } from "./saisie-actions";

type Filtre = Etape | "tous";
const FILTRES: { cle: Filtre; nom: string }[] = [{ cle: "tous", nom: "Tous" }, ...ETAPES.map((e) => ({ cle: e.cle, nom: e.tous }))];
export const DERNIERE_VUE = "vendia-articles-vue";

const etiquette = (p: Piece) => (p.etape === "vente" && p.statut !== "publie" ? STATUS_STYLES[p.statut].label : p.statut === "expedie" ? "Expédié" : ETAPES.find((e) => e.cle === p.etape)!.un);
const euros = (c: number | null) => (c == null ? "" : formatCents(c, { round: true }));

/** Tous les articles : en vitrine (grandes images) ou en tableau (on tape directement dedans). */
export function Mur({ pieces, etape, tableau }: { pieces: Piece[]; etape: Filtre; tableau: boolean }) {
  const [filtre, setFiltre] = useState<Filtre>(etape);
  const [liste, setListe] = useState(tableau);
  const montres = useMemo(() => (filtre === "tous" ? pieces : pieces.filter((p) => p.etape === filtre)), [pieces, filtre]);

  // L'adresse suit les boutons : on peut recharger, ou revenir d'une fiche, sans perdre sa place.
  useEffect(() => {
    const q = new URLSearchParams();
    if (filtre !== "tous") q.set("etape", filtre);
    if (liste) q.set("vue", "tableau");
    const adresse = `/articles${q.size ? `?${q}` : ""}`;
    if (location.pathname === "/articles" && adresse !== location.pathname + location.search) window.history.replaceState(null, "", adresse);
    try {
      sessionStorage.setItem(DERNIERE_VUE, adresse);
    } catch {}
  }, [filtre, liste]);

  return (
    <>
      <div className="rv-tete">
        <h1>Articles</h1>
        <div className="rv-filtres" role="group" aria-label="Filtrer">
          {FILTRES.map((f) => (
            <button key={f.cle} type="button" aria-pressed={f.cle === filtre} onClick={() => setFiltre(f.cle)}>
              {f.nom} <span>{f.cle === "tous" ? pieces.length : pieces.filter((p) => p.etape === f.cle).length}</span>
            </button>
          ))}
        </div>
        <div className="rv-filtres rv-droite" role="group" aria-label="Affichage">
          <button type="button" aria-pressed={!liste} onClick={() => setListe(false)}>
            Vitrine
          </button>
          <button type="button" aria-pressed={liste} onClick={() => setListe(true)}>
            Tableau
          </button>
        </div>
      </div>
      {!montres.length ? (
        <EmptyState
          title={pieces.length ? "Rien ici pour l’instant" : "Aucun article"}
          action={
            pieces.length ? null : (
              <ButtonLink href="/importer" variant="primary" className="rv-noir">
                Importer des photos
              </ButtonLink>
            )
          }
        >
          {!pieces.length
            ? "Importez vos photos : Vendia les range par vêtement et crée une fiche pour chacun."
            : filtre === "vendu"
              ? "Vos ventes s’afficheront ici dès la première."
              : "Changez de filtre pour retrouver vos articles."}
        </EmptyState>
      ) : liste ? (
        <Tableau pieces={montres} />
      ) : (
        <Vitrine pieces={montres} />
      )}
    </>
  );
}

/** Pour finir sur une ligne pleine, quelques tuiles prennent deux places : `large-N` dit à partir de combien de colonnes. */
function larges(n: number, colonnes: number): Set<number> {
  const trous = (colonnes - (n % colonnes)) % colonnes;
  if (!trous || n <= trous) return new Set();
  const pas = Math.max(1, Math.floor(n / trous));
  return new Set(Array.from({ length: trous }, (_, k) => k * pas + (pas > 1 ? 1 : 0)));
}

function Vitrine({ pieces }: { pieces: Piece[] }) {
  const [l2, l3, l4] = useMemo(() => [2, 3, 4].map((c) => larges(pieces.length, c)), [pieces.length]);
  return (
    <div className="rv-mur">
      {pieces.map((p, i) => (
        <Link
          key={p.id}
          href={`/articles/${encodeURIComponent(p.code)}`}
          className={cn("rv-tuile rv-revers", l2.has(i) && "rv-l2", l3.has(i) && "rv-l3", l4.has(i) && "rv-l4")}
          data-st={p.etape}
          style={teinte(p.champ)}
        >
          <span className="rv-haut">{etiquette(p)}</span>
          <span className="rv-mise">
            <Vetement piece={p} />
          </span>
          <span className="rv-leg">
            <span className="flex-1">
              <strong>{p.titre}</strong>
              <small>{p.etape === "finir" ? (p.manque.length ? `Manque ${direManque(p.manque)}` : "À relire") : [p.taille, p.bac && `bac ${nomBac(p.bac)}`].filter(Boolean).join(", ")}</small>
            </span>
            {p.prix != null ? <span className="rv-prix rv-num">{euros(p.prix)}</span> : null}
          </span>
        </Link>
      ))}
    </div>
  );
}

function Tableau({ pieces }: { pieces: Piece[] }) {
  return (
    <div className="rv-liste">
      <table>
        <thead>
          <tr>
            <th colSpan={2}>Article</th>
            <th>Taille</th>
            <th>Bac</th>
            <th>Prix</th>
            <th>Étape</th>
          </tr>
        </thead>
        <tbody>
          {pieces.map((p) => (
            <Ligne key={p.id} p={p} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Ligne({ p }: { p: Piece }) {
  const router = useRouter();
  const fiche = `/articles/${encodeURIComponent(p.code)}`;
  return (
    <tr
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest("input,a")) router.push(`${fiche}/modifier?retour=/articles`);
      }}
    >
      <td className="rv-v">
        <Link href={fiche} style={teinte(p.champ)} tabIndex={-1} aria-hidden="true">
          {p.mini ? (
            // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
            <img src={p.mini} alt="" loading="lazy" />
          ) : null}
        </Link>
      </td>
      <td className="rv-ti">
        <Link href={fiche}>{p.titre}</Link>
        <small>{[p.code, p.marque].filter(Boolean).join(", ")}</small>
      </td>
      <Case p={p} champ="taille" valeur={p.taille ?? ""} nom="Taille" classe="rv-tl" />
      <Case p={p} champ="bac" valeur={nomBac(p.bac) ?? ""} nom="Bac" classe="rv-bc" />
      <Case p={p} champ="prix" valeur={euros(p.prix)} nom="Prix" classe="rv-pr" />
      <td className="rv-st" style={teinte(p.champ)}>
        <i className={p.etape === "finir" ? "" : "rv-coin"} data-st={p.etape} aria-hidden="true" />
        {etiquette(p)}
      </td>
    </tr>
  );
}

/** Une case du tableau : on clique, on tape, Entrée passe à la ligne suivante, c'est enregistré. */
function Case({ p, champ, valeur, nom, classe }: { p: Piece; champ: Champ; valeur: string; nom: string; classe: string }) {
  const router = useRouter();
  const [texte, setTexte] = useState(valeur);
  const [connue, setConnue] = useState(valeur);
  // La base a changé (autre appareil, annulation) : la case suit, sauf pendant qu'on y écrit.
  if (valeur !== connue) {
    setConnue(valeur);
    setTexte(valeur);
  }

  const garder = async (nouveau: string, precedent: string) => {
    const r = await saisir(p.id, champ, nouveau);
    if (r.error) {
      setTexte(precedent);
      dire(r.error);
      return;
    }
    const retenu = champ === "prix" ? euros(r.prix ?? null) : ((champ === "bac" ? nomBac(r.texte ?? null) : r.texte) ?? "");
    setTexte(retenu);
    dire(r.etape === "pret" && p.etape === "finir" ? `${p.code} est prêt` : "Enregistré", precedent || champ !== "prix" ? () => void garder(precedent, retenu) : undefined);
    router.refresh();
  };

  return (
    <td className={classe}>
      <input
        className={cn("rv-case rv-nu rv-num", !texte && p.etape !== "vendu" && "rv-vide")}
        data-k={champ}
        value={texte}
        placeholder={p.etape === "vendu" ? "" : `${nom} ?`}
        aria-label={`${nom} de ${p.code}`}
        autoComplete="off"
        inputMode={champ === "prix" ? "decimal" : undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={() => {
          if (texte.trim() !== valeur.trim()) void garder(texte, valeur);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setTexte(valeur);
            const el = e.currentTarget;
            requestAnimationFrame(() => el.blur());
          }
          if (!["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          const toutes = [...document.querySelectorAll<HTMLInputElement>(`.rv-case[data-k=${champ}]`)];
          const suivante = toutes[toutes.indexOf(e.currentTarget) + (e.key === "ArrowUp" ? -1 : 1)];
          if (suivante) suivante.focus();
          else e.currentTarget.blur();
        }}
      />
    </td>
  );
}
