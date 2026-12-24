"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { dire } from "@/components/ui/toast";

async function copier(texte: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    dire("Le navigateur a refusé la copie. Sélectionnez le texte à la main.");
    return false;
  }
}

/** Texte d'annonce avec un bouton « Copier » pour le coller dans Vinted. */
export function CopyBlock({ label, text, multiline = false, onCopy }: { label: string; text: string; multiline?: boolean; onCopy?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline gap-3 text-sm text-subtle">
        {label}
        <button
          type="button"
          onClick={async () => {
            if (!(await copier(text))) return;
            setCopied(true);
            onCopy?.();
            setTimeout(() => setCopied(false), 1500);
          }}
          className="rv-lien ml-auto text-sm text-ink"
        >
          {copied ? "Copié" : "Copier"}
        </button>
      </span>
      <p className={cn("m-0 max-w-[40em] text-base leading-normal", multiline ? "whitespace-pre-line" : "font-bold")}>{text}</p>
    </div>
  );
}

/** Titre et description d'un coup. */
export function CopyAll({ title, description }: { title: string; description: string }) {
  return (
    <button type="button" className="rv-lien" onClick={async () => (await copier(`${title}\n\n${description}`)) && dire("Annonce copiée")}>
      Tout copier
    </button>
  );
}
