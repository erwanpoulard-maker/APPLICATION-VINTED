"use client";

import { plural } from "@/lib/text/plural";
import { useState } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { champDe, teinte } from "@/lib/revers/champs";
import type { CommitResult } from "@/lib/photos/commit";
import { CommitPanel, type AwaitingItem } from "./commit-panel";
import type { Decor } from "./table-seance";
import { ImportAnalyzer } from "./import-analyzer";
import { clearDraft } from "@/lib/photos/draft-store";

/** Import complet : analyse, corrections, création des articles, puis suite du travail. */
export function ImportWorkspace({
  decor,
  awaiting,
  existing,
  brands,
  connected,
}: {
  /** Derniers vêtements : ils habillent la table tant qu'elle est vide. */
  decor: Decor[];
  awaiting: AwaitingItem[];
  existing: AwaitingItem[];
  brands: string[];
  connected: boolean;
}) {
  const [result, setResult] = useState<CommitResult | null>(null);
  const [images, setImages] = useState<(string | null)[]>([]);
  const [session, setSession] = useState(0);

  if (result) {
    const crees = result.items.filter((i) => i.created).length;
    const rejoints = result.items.length - crees;
    return (
      <div className="rv-plein">
        <div className="rv-appel items-end!" style={teinte("klein")}>
          <div>
            <h1 className="rv-titre">{crees ? plural(crees, crees > 1 ? "articles créés" : "article créé") : plural(rejoints, rejoints > 1 ? "articles complétés" : "article complété")}</h1>
            <p>
              {crees && rejoints ? `Et ${plural(rejoints, "article(s)")} déjà là ${rejoints > 1 ? "ont" : "a"} reçu ses photos. ` : ""}Il reste la taille, le prix et le bac. Une question à la fois, ici ou sur votre
              autre appareil.
            </p>
            {result.unsorted ? <p>{plural(result.unsorted, "photo(s)")} sans vêtement {result.unsorted > 1 ? "attendent" : "attend"} dans « Photos à trier ».</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <ButtonLink href="/articles/finir" variant="primary" className="rv-b">
              Les finir
            </ButtonLink>
            <button
              type="button"
              className="rv-lien"
              onClick={() => {
                images.forEach((u) => u && URL.revokeObjectURL(u));
                setImages([]);
                setResult(null);
                setSession((s) => s + 1);
              }}
            >
              Importer une autre séance
            </button>
          </div>
        </div>
        <div className="rv-nes">
          {result.items.map((i, k) => (
            <Link key={i.itemId} href={`/articles/${i.code}`} className="rv-revers" style={{ ...teinte(champDe(Number(i.code.split("-").at(-1)) || k)), "--i": k } as React.CSSProperties}>
              <b>{i.code}</b>
              {/* eslint-disable-next-line @next/next/no-img-element -- photo encore dans le navigateur */}
              {images[k] ? <img src={images[k]} alt="" /> : null}
              <span>
                {i.title ?? "Sans titre"}, {plural(i.photoCount, "photo(s)")}
              </span>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <ImportAnalyzer
      brands={brands}
      decor={decor}
      awaiting={connected ? awaiting : []}
      existing={connected ? existing : []}
      key={session}
      onReady={(input) =>
        connected ? (
          <CommitPanel {...input} awaiting={awaiting} existing={existing} onDone={(r, premieres) => {
            // Tout est en ligne : la copie gardée sur le PC ne sert plus.
            void clearDraft();
            setImages(premieres);
            setResult(r);
          }} />
        ) : (
          <Card>
            <CardTitle>Créer les articles</CardTitle>
            <p className="m-0 text-sm text-subtle">La base de données n’est pas branchée : l’envoi des photos et la création des articles sont désactivés.</p>
          </Card>
        )
      }
    />
  );
}
