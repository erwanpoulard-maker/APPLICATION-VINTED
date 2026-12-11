"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { resetDescriptionToTemplate, setItemTemplate } from "../../publication/actions";

/**
 * Choix du modèle d'annonce pour cet article. « Automatique » prend celui de
 * sa catégorie, sinon le modèle général. Si une description a été retouchée
 * à la main, elle reste prioritaire : un bouton permet de revenir au modèle.
 */
export function TemplateChooser({
  itemId,
  chosenId,
  usedName,
  templates,
  hasSavedDescription,
}: {
  itemId: string;
  chosenId: string | null;
  usedName: string | null;
  templates: { id: string; name: string }[];
  hasSavedDescription: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
      else router.refresh();
    });

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-line bg-sunken px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`tpl-${itemId}`} className="font-[550] text-subtle">
          Modèle
        </label>
        <select
          id={`tpl-${itemId}`}
          value={chosenId ?? ""}
          disabled={pending}
          onChange={(e) => run(() => setItemTemplate(itemId, e.target.value || null))}
          className="h-8 rounded-md border border-line-strong bg-surface px-2 text-sm"
        >
          <option value="">Automatique{!chosenId && usedName ? ` (${usedName})` : !chosenId ? " (modèle général)" : ""}</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <Link href="/publication/modeles" className="text-subtle">
          gérer les modèles
        </Link>
        {hasSavedDescription ? (
          confirm ? (
            <span className="ml-auto flex items-center gap-2">
              Remplacer la description de la fiche par celle du modèle ?
              <button type="button" className="font-[550] text-pin-ink underline" onClick={() => run(() => resetDescriptionToTemplate(itemId))}>
                Oui
              </button>
              <button type="button" className="underline" onClick={() => setConfirm(false)}>
                Non
              </button>
            </span>
          ) : (
            <button type="button" className="ml-auto text-subtle underline" onClick={() => setConfirm(true)}>
              description retouchée à la main : utiliser le modèle
            </button>
          )
        ) : null}
      </div>
      {error ? <p className="m-0 text-warn-ink">{error}</p> : null}
    </div>
  );
}
