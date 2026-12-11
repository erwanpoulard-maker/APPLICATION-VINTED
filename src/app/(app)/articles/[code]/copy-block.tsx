"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";

/** Texte d'annonce avec un bouton « Copier » pour le coller dans Vinted. */
export function CopyBlock({ label, text, multiline = false, onCopy }: { label: string; text: string; multiline?: boolean; onCopy?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-2 text-xs font-[550] text-subtle">
        {label}
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            onCopy?.();
            setTimeout(() => setCopied(false), 1500);
          }}
          className={cn(
            "ml-auto rounded-md border px-3.5 py-1.5 text-sm font-[550] transition-colors md:rounded-sm md:px-2 md:py-0.5 md:text-xs",
            copied ? "tone-green" : "border-line-strong bg-surface text-ink hover:bg-sunken",
          )}
        >
          {copied ? "Copié" : "Copier"}
        </button>
      </span>
      <p className={cn("m-0 rounded-md border border-line bg-sunken px-3 py-2 text-sm", multiline ? "whitespace-pre-line" : "font-[550]")}>{text}</p>
    </div>
  );
}
