"use client";

import { plural } from "@/lib/text/plural";
import { useState } from "react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import type { CommitResult } from "@/lib/photos/commit";
import { CommitPanel, type AwaitingItem } from "./commit-panel";
import { ImportAnalyzer } from "./import-analyzer";
import { clearDraft } from "@/lib/photos/draft-store";

/** Import complet : analyse, corrections, création des articles, puis suite du travail. */
export function ImportWorkspace({
  awaiting,
  existing,
  brands,
  connected,
}: {
  awaiting: AwaitingItem[];
  existing: AwaitingItem[];
  brands: string[];
  connected: boolean;
}) {
  const [result, setResult] = useState<CommitResult | null>(null);
  const [session, setSession] = useState(0);

  if (result) {
    const first = result.items[0];
    return (
      <Card className="border-pin">
        <CardTitle aside="en ligne : déjà visibles sur votre autre appareil (PC ou téléphone)">
          {plural(result.items.filter((i) => i.created).length, "article(s) créé(s)")}, {plural(result.items.length, "vêtement(s) rattaché(s)")}
        </CardTitle>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
          {result.items.map((i) => (
            <li key={i.itemId}>
              <Link href={`/articles/${i.code}`} className="font-[550] text-pin-ink">
                {i.code}
              </Link>{" "}
              · {i.title ?? "sans titre"} · {plural(i.photoCount, "photo(s)")}{i.created ? "" : " · article existant"}
            </li>
          ))}
        </ul>
        <p className="m-0 mt-3 text-sm text-muted">
          Taille, mesures, bac, état, prix : remplissez-les ici ou sur votre PC, comme vous voulez. Ce qui est enregistré d’un côté apparaît de l’autre en quelques
          secondes, sans recharger.
        </p>
        {result.unsorted > 0 ? <p className="m-0 mt-3 text-sm text-warn-ink">{plural(result.unsorted, "photo(s)")} en attente dans « Photos à trier ».</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {first ? (
            <ButtonLink href={`/articles/${first.code}`} variant="primary">
              Compléter le premier article
            </ButtonLink>
          ) : null}
          <ButtonLink href="/articles?statut=brouillon">Voir les articles à préparer</ButtonLink>
          <Button
            variant="ghost"
            onClick={() => {
              setResult(null);
              setSession((s) => s + 1);
            }}
          >
            Importer une autre séance
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <ImportAnalyzer
      brands={brands}
      awaiting={connected ? awaiting : []}
      existing={connected ? existing : []}
      key={session}
      onReady={(input) =>
        connected ? (
          <CommitPanel {...input} awaiting={awaiting} existing={existing} onDone={(r) => {
            // Tout est en ligne : la copie gardée sur le PC ne sert plus.
            void clearDraft();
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
