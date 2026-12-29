"use client";

import { useState } from "react";
import { CaseNumero } from "@/components/revers/numero";
import { Button } from "@/components/ui/button";
import { designer } from "@/lib/domain/numero";
import { mergeInto, mergeWithPrevious, numeroter, trashMany, valider, viser, type EditableGroup } from "@/lib/photos/group-edit";
import { photoAPrendre, question, titreDe } from "@/lib/photos/seance";
import type { Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { Casier, type Atelier } from "./casier";
import type { Proposition, Seance } from "./use-seance";

/** « N° A12, Pull torsadé beige » : de quoi reconnaître un article dans une liste. */
export const direArticle = (p: { numero: string | null | undefined; titre: string }): string => [p.numero && `N° ${p.numero}`, p.titre].filter(Boolean).join(", ");

/** Le numéro et le titre d'un vêtement de la séance, ou ceux de l'article qui le reçoit. */
export const etiquette = (g: EditableGroup, articles: ReadonlyMap<string, Piece>): { numero: string | null | undefined; titre: string } =>
  (g.targetItemId ? articles.get(g.targetItemId) : undefined) ?? { numero: g.numero, titre: titreDe(g) ?? "Vêtement sans titre" };

/** Un vêtement de la séance dans une phrase : son numéro, sinon son titre. */
export const nommer = (g: EditableGroup, articles: ReadonlyMap<string, Piece>): string => designer(etiquette(g, articles));

/** Un vêtement de la séance : son numéro, ce que Vendia a lu, et la question quand il y en a une. */
export function Vetement({
  g,
  s,
  atelier,
  articles,
  proposition,
  numerote,
  double,
  proposer,
  premier,
  seul,
  choisirSonVetement,
}: {
  g: EditableGroup;
  s: Seance;
  atelier: Atelier;
  articles: ReadonlyMap<string, Piece>;
  proposition: Proposition | undefined;
  /** La base sait garder les numéros. */
  numerote: boolean;
  double: boolean;
  proposer: () => string | null;
  /** Le premier de la liste n'a rien au-dessus de lui. */
  premier: boolean;
  /** Le seul vêtement de la séance : ses photos n'ont pas d'autre endroit où aller. */
  seul: boolean;
  /** Photo isolée : la choisir, pour montrer où elle peut aller. */
  choisirSonVetement: () => void;
}) {
  const cible = g.targetItemId ? articles.get(g.targetItemId) : undefined;
  const nom = nommer(g, articles);
  const titre = titreDe(g);
  const manque = photoAPrendre(g);
  return (
    <Casier
      cle={g.key}
      nom={nom}
      ids={g.photoIds}
      plie={!!cible || !!g.numero}
      atelier={atelier}
      demande={<Demande g={g} s={s} atelier={atelier} articles={articles} proposition={proposition} seul={seul} choisirSonVetement={choisirSonVetement} />}
      entete={
        cible ? (
          <>
            <b className="rv-titre-casier">{direArticle(cible)}</b>
            <p>{plural(g.photoIds.length, "photo(s)")} à ajouter à cet article.</p>
            <button type="button" className="rv-lien" onClick={() => s.changer((r) => viser(r, g.key, null))}>
              Non, nouvel article
            </button>
          </>
        ) : (
          <>
            {numerote ? (
              <span className="rv-son-numero">
                N° <CaseNumero valeur={g.numero ?? null} nom={titre ?? "ce vêtement"} double={double} proposer={proposer} garder={(n) => s.changer((r) => numeroter(r, g.key, n))} />
              </span>
            ) : null}
            <b className="rv-titre-casier">{titre ?? "Vêtement sans titre"}</b>
            <p>{[g.info?.brand, g.info?.size && `taille ${g.info.size}`, plural(g.photoIds.length, "photo(s)")].filter(Boolean).join(", ")}</p>
            {g.relire ? <p>Vendia relit ce vêtement.</p> : manque ? <p>{manque}</p> : null}
          </>
        )
      }
      pied={
        <>
          {premier ? null : (
            <button type="button" onClick={() => s.changer((r) => mergeWithPrevious(r, g.key), "Vêtements réunis")}>
              Réunir avec celui du dessus
            </button>
          )}
          <AutresChoix g={g} s={s} articles={articles} />
        </>
      }
    />
  );
}

/** Une seule question à la fois, et seulement quand Vendia hésite. */
function Demande({
  g,
  s,
  atelier,
  articles,
  proposition: p,
  seul,
  choisirSonVetement,
}: Pick<Parameters<typeof Vetement>[0], "g" | "s" | "atelier" | "articles" | "proposition" | "seul" | "choisirSonVetement">) {
  if (p) {
    const autre = "key" in p.vers ? s.rangement.groups.find((x) => x.key === (p.vers as { key: string }).key) : undefined;
    const article = "itemId" in p.vers ? articles.get(p.vers.itemId) : undefined;
    const image = autre ? atelier.photos.get(autre.photoIds[0])?.url : article?.mini;
    return (
      <div className="rv-demande">
        {/* eslint-disable-next-line @next/next/no-img-element -- photo du navigateur, ou lien signé temporaire */}
        {image ? <img src={image} alt="" /> : null}
        <p>
          <b>{autre ? `C’est le même vêtement que ${nommer(autre, articles)} ?` : `Déjà enregistré ? On dirait ${direArticle(article!)}.`}</b> {p.raison}
        </p>
        <div className="rv-gestes">
          {autre ? (
            <Button variant="primary" onClick={() => s.changer((r) => mergeInto(r, g.key, autre.key), "Vêtements réunis")}>
              Oui, les réunir
            </Button>
          ) : (
            <Button variant="primary" onClick={() => s.changer((r) => viser(r, g.key, article!.id), `Photos à ajouter à ${designer(article!)}`)}>
              Oui, y ajouter ces photos
            </Button>
          )}
          <Button className="rv-b" onClick={() => s.oublierProposition(g.key)}>
            Non
          </Button>
        </div>
      </div>
    );
  }
  const isolee = g.photoIds.length === 1;
  const texte = g.targetItemId || (isolee && seul) ? null : question(g);
  if (!texte) return null;
  return (
    <div className="rv-demande">
      <p>
        <b>{texte}</b> {isolee ? null : "Sinon, cochez la photo en trop."}
      </p>
      <div className="rv-gestes">
        {isolee ? (
          <Button variant="primary" onClick={choisirSonVetement}>
            Choisir son vêtement
          </Button>
        ) : null}
        <Button className={isolee ? "rv-b" : undefined} variant={isolee ? "secondary" : "primary"} onClick={() => s.changer((r) => valider(r, g.key))}>
          {isolee ? "Non, il est à part" : "Oui, c’est le même"}
        </Button>
      </div>
    </div>
  );
}

/** Le plus rare, replié : photos oubliées d'un article déjà enregistré, vêtement à ne pas garder. */
function AutresChoix({ g, s, articles }: Pick<Parameters<typeof Vetement>[0], "g" | "s" | "articles">) {
  const [ouvert, setOuvert] = useState(false);
  const enStock = ouvert ? [...articles.values()].filter((p) => p.etape !== "vendu") : [];
  const options = (liste: Piece[]) =>
    liste.map((p) => (
      <option key={p.id} value={p.id}>
        {direArticle(p)}
      </option>
    ));
  return (
    <details open={ouvert} onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary>Autres choix</summary>
      {ouvert ? (
        <div>
          {enStock.length ? (
            <label>
              Ces photos vont avec un article déjà enregistré{" "}:
              <select
                value={g.targetItemId ?? ""}
                onChange={(e) => {
                  const choix = e.target.value || null;
                  s.changer((r) => viser(r, g.key, choix), choix ? `Photos à ajouter à ${designer(articles.get(choix)!)}` : undefined);
                }}
              >
                <option value="">Non, nouvel article</option>
                {enStock.some((p) => !p.img) ? <optgroup label="Encore sans photo">{options(enStock.filter((p) => !p.img))}</optgroup> : null}
                <optgroup label="Déjà enregistrés">{options(enStock.filter((p) => p.img))}</optgroup>
              </select>
            </label>
          ) : null}
          <button type="button" onClick={() => s.changer((r) => trashMany(r, g.photoIds), "Vêtement écarté")}>
            Écarter ce vêtement
          </button>
        </div>
      ) : null}
    </details>
  );
}
