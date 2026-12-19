"use client";

import { plural } from "@/lib/text/plural";
import { useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { parseGroupNumber } from "@/lib/photos/group-edit";

/**
 * Barre en bas de l'écran dès qu'une photo est sélectionnée : taper le numéro
 * du vêtement (« 11 ») puis Entrée pour y déplacer la sélection, sans
 * glisser-déposer sur toute la page.
 */
export function SelectionBar({
  count,
  groupCount,
  inputRef,
  onMove,
  onNewGroup,
  onTrash,
  onClear,
}: {
  count: number;
  groupCount: number;
  inputRef: RefObject<HTMLInputElement | null>;
  onMove: (groupIndex: number) => void;
  onNewGroup: () => void;
  onTrash: () => void;
  onClear: () => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const move = () => {
    const index = parseGroupNumber(text, groupCount);
    if (index == null) {
      setError(`Tapez un numéro de vêtement entre 1 et ${groupCount}.`);
      return;
    }
    onMove(index);
    setText("");
    setError(null);
  };
  return (
    <div
      role="toolbar"
      aria-label="Photos sélectionnées"
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 md:bottom-4 z-40 flex w-[min(820px,calc(100vw-2rem))] -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-pin bg-surface px-4 py-3 shadow-2xl"
    >
      <strong className="text-sm">{plural(count, "photo(s) sélectionnée(s)")}</strong>
      <label className="flex items-center gap-1.5 text-sm">
        Déplacer vers le vêtement
        <input
          ref={inputRef}
          // Dès la première photo cochée, on peut taper le numéro directement.
          autoFocus
          value={text}
          inputMode="numeric"
          placeholder="n°"
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              move();
            } else if (e.key === "Escape") onClear();
          }}
          className="h-8 w-16 rounded-md border border-line-strong bg-surface px-2 text-sm tabular-nums"
        />
      </label>
      <Button className="h-8 px-3 text-xs" onClick={move}>
        Déplacer
      </Button>
      <Button className="h-8 px-3 text-xs" onClick={onNewGroup}>
        Nouveau vêtement
      </Button>
      <Button className="h-8 px-3 text-xs" onClick={onTrash}>
        🗑 Corbeille
      </Button>
      <button type="button" onClick={onClear} className="ml-auto text-xs text-subtle underline">
        Tout désélectionner
      </button>
      {error ? <span className="w-full text-xs text-warn-ink">{error}</span> : null}
    </div>
  );
}
