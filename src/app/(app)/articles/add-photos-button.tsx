"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { uploadPhotosForItem } from "@/lib/photos/add-to-item";
import { Trait } from "@/components/ui/icons";
import { attachPhotos } from "./photo-actions";

/**
 * « Ajouter des photos » : choisir une ou plusieurs photos (iPhone HEIC compris),
 * elles s'ajoutent à la fin de l'article. Rien d'autre ne bouge.
 */
export function AddPhotosButton({ itemId, onDone, className }: { itemId: string; onDone?: () => void; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setNote(null);
    const supabase = createClient();
    try {
      const { photoIds, skipped } = await uploadPhotosForItem(supabase, itemId, files, (done, total) =>
        setBusy(total > 1 ? `Envoi ${Math.min(done + 1, total)} sur ${total}…` : "Envoi de la photo…"),
      );
      if (photoIds.length) {
        const r = await attachPhotos(itemId, photoIds);
        if (r.error) throw new Error(r.error);
      }
      const added = photoIds.length;
      setNote({
        ok: added > 0,
        text: [added ? `${added} photo${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""}.` : null, skipped.length ? `Non ajoutée${skipped.length > 1 ? "s" : ""} : ${skipped.join(", ")}.` : null]
          .filter(Boolean)
          .join(" "),
      });
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ajout impossible, réessayez.");
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <span className="flex flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        multiple
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => void add(Array.from(e.target.files ?? []))}
      />
      <button
        type="button"
        disabled={busy != null}
        onClick={() => input.current?.click()}
        className={
          className ??
          "rv-outil"
        }
      >
        {busy ?? (
          <>
            <Trait name="plus" /> Ajouter des photos
          </>
        )}
      </button>
      {note ? <span className={note.ok ? "text-xs text-pin-ink" : "text-xs text-warn-ink"}>{note.text}</span> : null}
      {error ? <span role="alert" className="text-xs text-warn-ink">{error}</span> : null}
    </span>
  );
}
