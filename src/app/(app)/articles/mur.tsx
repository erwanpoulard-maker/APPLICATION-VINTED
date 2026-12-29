"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Carte } from "@/components/revers/carte";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Menu } from "@/components/ui/menu";
import { readVintedDrafts } from "@/lib/extension/bridge";
import { ETAPES, type Etape } from "@/lib/revers/etapes";
import { ranger, type Tri } from "@/lib/revers/jours";
import type { Piece } from "@/lib/revers/piece";
import { Selection } from "./selection";
import { Tableau } from "./tableau";
import { noterListe, VUE_COOKIE, type VueArticles } from "./vue";

type Filtre = Etape | "tous";
const FILTRES: { cle: Filtre; nom: string }[] = [{ cle: "tous", nom: "Tous" }, ...ETAPES.map((e) => ({ cle: e.cle, nom: e.tous }))];

/** Les brouillons que l'extension a enregistrés sur Vinted, relus à chaque retour sur la page. */
function useBrouillons(pieces: Piece[]): ReadonlySet<string> {
  const [codes, setCodes] = useState<ReadonlySet<string>>(new Set());
  const aVerifier = useMemo(() => pieces.filter((p) => p.etape === "finir" || p.etape === "pret").map((p) => p.code), [pieces]);
  useEffect(() => {
    if (!aVerifier.length) return;
    let vivant = true;
    const lire = () => void readVintedDrafts(aVerifier).then((d) => vivant && setCodes(new Set(Object.keys(d))));
    const avance = (e: MessageEvent) => e.source === window && e.data?.source === "pli-extension" && e.data.type === "series" && lire();
    lire();
    window.addEventListener("focus", lire);
    window.addEventListener("message", avance);
    return () => {
      vivant = false;
      window.removeEventListener("focus", lire);
      window.removeEventListener("message", avance);
    };
  }, [aVerifier]);
  return codes;
}

/** Tous les articles : en tableau (on tape directement dedans, on coche pour agir sur plusieurs) ou en photos. */
export function Mur({ pieces, etape, vue: vueInitiale, tri: triInitial, aujourdhui }: { pieces: Piece[]; etape: Filtre; vue: VueArticles; tri: Tri; aujourdhui: string }) {
  const [filtre, setFiltre] = useState<Filtre>(etape);
  const [vue, setVue] = useState<VueArticles>(vueInitiale);
  const [tri, setTri] = useState<Tri>(triInitial);
  const [coches, setCoches] = useState<ReadonlySet<string>>(new Set());
  const brouillons = useBrouillons(pieces);
  // Dans l'ordre affiché : une série part sur Vinted dans le même ordre que le tableau.
  const montres = useMemo(() => ranger(filtre === "tous" ? pieces : pieces.filter((p) => p.etape === filtre), vue === "tableau" ? tri : "jour").flatMap((g) => g.pieces), [pieces, filtre, vue, tri]);

  // L'adresse suit les boutons : on peut recharger, ou revenir d'une fiche, sans perdre sa place.
  useEffect(() => {
    const q = new URLSearchParams();
    if (filtre !== "tous") q.set("etape", filtre);
    if (vue === "vitrine") q.set("vue", vue);
    else if (tri === "numero") q.set("tri", tri);
    const adresse = `/articles${q.size ? `?${q}` : ""}`;
    if (location.pathname === "/articles" && adresse !== location.pathname + location.search) window.history.replaceState(null, "", adresse);
    noterListe(adresse);
  }, [filtre, vue, tri]);

  const montrer = (v: VueArticles) => {
    setVue(v);
    // Son choix est gardé sur cet appareil.
    document.cookie = `${VUE_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
  };

  // « Tout sélectionner » prend les articles prêts, sauf ceux qui attendent déjà en brouillon sur Vinted.
  const cible = filtre === "tous" ? "pret" : filtre;
  const memeEtape = montres.filter((p) => p.etape === cible);
  const proposes = memeEtape.filter((p) => cible !== "pret" || !brouillons.has(p.code));
  const libelle = proposes.length
    ? filtre === "tous"
      ? `Sélectionner les articles prêts (${proposes.length})`
      : `Tout sélectionner (${proposes.length})`
    : memeEtape.length
      ? "Tous les prêts ont déjà un brouillon sur Vinted"
      : "Aucun article prêt à sélectionner";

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
        <div className="rv-droite">
          {vue === "tableau" ? (
            <div className="rv-choisir" role="group" aria-label="Ranger">
              <button type="button" aria-pressed={tri === "jour"} onClick={() => setTri("jour")}>
                Par jour
              </button>
              <button type="button" aria-pressed={tri === "numero"} onClick={() => setTri("numero")}>
                Par numéro
              </button>
            </div>
          ) : null}
          <div className="rv-choisir" role="group" aria-label="Affichage">
            <button type="button" aria-pressed={vue === "tableau"} onClick={() => montrer("tableau")}>
              Tableau
            </button>
            <button type="button" aria-pressed={vue === "vitrine"} onClick={() => montrer("vitrine")}>
              Photos
            </button>
          </div>
          <Menu nom="Autres actions" bouton="rv-autres" cote="droite">
            <Link href="/articles/nouveau">Saisir un article à la main</Link>
            <Link href="/articles/a-completer">Compléter avec l’IA</Link>
            <Link href="/articles/en-lot">Modifier plusieurs articles</Link>
            <a href="/articles/export" download>
              Sauvegarde Excel
            </a>
            <Link href="/articles/supprimes">Articles supprimés</Link>
          </Menu>
        </div>
      </div>
      {!montres.length ? (
        <div className="px-(--gouttiere) py-5">
          <EmptyState
            title={pieces.length ? "Rien ici pour l’instant" : "Aucun article"}
            action={
              pieces.length ? null : (
                <ButtonLink href="/importer" variant="primary">
                  Importer des photos
                </ButtonLink>
              )
            }
          >
            {!pieces.length
              ? "Importez vos photos : Vendia les range par vêtement et crée une fiche pour chacun."
              : filtre === "vendu"
                ? "Vos ventes s’afficheront ici dès la première."
                : "Changez de filtre pour retrouver vos articles."}
          </EmptyState>
        </div>
      ) : vue === "tableau" ? (
        <>
          {filtre === "vendu" ? null : (
            <Selection proposes={proposes} libelle={libelle} choisis={montres.filter((p) => coches.has(p.id))} deja={brouillons} choisir={(l) => setCoches(new Set(l.map((p) => p.id)))} />
          )}
          <Tableau
            pieces={montres}
            toutes={pieces}
            aujourdhui={aujourdhui}
            tri={tri}
            brouillons={brouillons}
            coches={coches}
            cocher={(p, oui) =>
              setCoches((avant) => {
                const n = new Set(avant);
                if (oui) n.add(p.id);
                else n.delete(p.id);
                return n;
              })
            }
          />
        </>
      ) : (
        // Même ordre que le tableau : la dernière séance d'abord, dans l'ordre des photos.
        <div className="rv-cartons">
          {montres.map((p) => (
            <Carte key={p.id} p={p} />
          ))}
        </div>
      )}
    </>
  );
}
