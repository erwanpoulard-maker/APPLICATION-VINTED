"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { hasGeminiBackground } from "@/lib/photos/retouch";
import { blobToPixels, dropRetouch, encodeRetouched, saveRetouch } from "@/lib/photos/retouch-render";
import { createClient } from "@/lib/supabase/client";
import { loadBackgroundPrompt, saveBackgroundPrompt } from "../background-actions";
import type { ItemPhoto } from "./item-photos";

interface Result {
  image: string;
  same: boolean;
  differences: string[];
}

/**
 * Fond refait par Gemini sur une photo prise par la personne, avec SON prompt,
 * transmis mot pour mot. Avant / après, puis elle choisit. Si l'article a
 * changé, l'image ne peut pas être gardée : l'annonce doit montrer le vrai.
 */
export function GeminiBackground({ photos, onClose, onSaved }: { photos: ItemPhoto[]; onClose: () => void; onSaved: () => void }) {
  const [photoId, setPhotoId] = useState(photos[0]?.id ?? "");
  const [saved, setSaved] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<string | null>("Chargement…");
  const [error, setError] = useState<string | null>(null);
  const photo = photos.find((p) => p.id === photoId);
  const done = hasGeminiBackground(photo?.retouch);

  useEffect(() => {
    let alive = true;
    void loadBackgroundPrompt()
      .catch(() => ({ prompt: "", error: "Prompt illisible, rechargez la page." }))
      .then((r) => {
        if (!alive) return;
        setSaved(r.prompt);
        setPrompt(r.prompt);
        setEditing(!r.prompt);
        if (r.error) setError(r.error);
        setBusy(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ça n’a pas marché, réessayez.");
    } finally {
      setBusy(null);
    }
  };

  const savePrompt = () =>
    run("Enregistrement…", async () => {
      const r = await saveBackgroundPrompt(prompt);
      if (r.error) throw new Error(r.error);
      setSaved(prompt);
      setEditing(false);
    });

  const generate = () =>
    run("Gemini refait le fond, puis Vendia contrôle l’article (30 à 60 secondes)…", async () => {
      setResult(null);
      const res = await fetch("/api/photos/fond", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ photoId }) });
      const json = (await res.json().catch(() => null)) as (Result & { error?: string }) | null;
      if (!res.ok || !json?.image) throw new Error(json?.error ?? "Gemini ne répond pas, réessayez.");
      setResult(json);
    });

  const keep = () =>
    run("Enregistrement de la photo…", async () => {
      if (!result?.same || !photo?.displayPath) return;
      const files = await encodeRetouched(await blobToPixels(await (await fetch(result.image)).blob()));
      const settings = { v: 1, intensity: 0, light: false, color: false, straighten: false, angle: null, crop: false, background: false, gemini: true } as const;
      const r = await saveRetouch(createClient(), { id: photo.id, displayPath: photo.displayPath }, files, settings);
      if (r.error) throw new Error(r.error);
      setResult(null);
      onSaved();
    });

  const revert = () =>
    run("Retour à l’original…", async () => {
      if (!photo?.displayPath) return;
      const r = await dropRetouch(createClient(), { id: photo.id, displayPath: photo.displayPath });
      if (r.error) throw new Error(r.error);
      onSaved();
    });

  const after = result?.image ?? (done ? photo?.displayUrl : null);

  return (
    <div role="dialog" aria-modal="true" aria-label="Fond avec Gemini" className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/80 p-3 sm:items-center sm:p-6">
      <div className="flex max-h-full w-full max-w-[720px] flex-col gap-3 overflow-y-auto rounded-lg bg-surface p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <h2 className="m-0 text-lg font-[650]">Fond avec Gemini</h2>
          <Button variant="ghost" onClick={onClose} disabled={busy != null}>
            Fermer
          </Button>
        </div>

        {editing ? (
          <div className="flex flex-col gap-2">
            <label className="text-sm font-[550]" htmlFor="gemini-prompt">
              Votre prompt
            </label>
            <textarea
              id="gemini-prompt"
              rows={6}
              maxLength={8000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Collez ici votre prompt"
              className="rounded-md border border-line-strong px-3 py-2 text-base"
            />
            <p className="m-0 text-xs text-subtle">Envoyé à Gemini mot pour mot, avec chaque photo.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={busy != null || !prompt.trim()} onClick={() => void savePrompt()}>
                Enregistrer le prompt
              </Button>
              {saved ? (
                <Button
                  variant="ghost"
                  disabled={busy != null}
                  onClick={() => {
                    setPrompt(saved);
                    setEditing(false);
                  }}
                >
                  Annuler
                </Button>
              ) : null}
            </div>
          </div>
        ) : saved ? (
          <div className="flex items-start justify-between gap-3 rounded-md bg-sunken p-3 text-sm">
            <p className="m-0 line-clamp-3 min-w-0 whitespace-pre-wrap">{saved}</p>
            <button type="button" className="shrink-0 text-pin underline" disabled={busy != null} onClick={() => setEditing(true)}>
              Changer
            </button>
          </div>
        ) : null}

        {photos.length > 1 ? (
          <ul className="m-0 flex shrink-0 list-none gap-2 overflow-x-auto p-0.5">
            {photos.map((p) => (
              <li key={p.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={p.id === photoId}
                  aria-label={`Choisir ${p.name}`}
                  disabled={busy != null}
                  onClick={() => {
                    setPhotoId(p.id);
                    setResult(null);
                    setError(null);
                  }}
                  className={cn("block h-20 w-15 overflow-hidden rounded-md border-2 bg-placeholder p-0", p.id === photoId ? "border-pin" : "border-transparent")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                  {p.thumbUrl ? <img src={p.thumbUrl} alt="" className="size-full object-cover" /> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Avant (original, gardé)", src: photo?.originalUrl ?? null },
            { label: "Après", src: after ?? null },
          ].map((v) => (
            <figure key={v.label} className="m-0 flex flex-col gap-1">
              <figcaption className="text-xs text-subtle">{v.label}</figcaption>
              <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-md bg-placeholder">
                {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                {v.src ? <img src={v.src} alt={v.label} className="size-full object-contain" /> : null}
              </div>
            </figure>
          ))}
        </div>

        {result && !result.same ? (
          <div role="alert" className="rounded-md bg-[#fdeceb] px-3 py-2 text-sm text-[#a1281b]">
            <p className="m-0 font-semibold">Gemini a changé l’article : cette image ne peut pas aller dans l’annonce.</p>
            {result.differences.length ? (
              <ul className="m-0 pl-4">
                {result.differences.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : result ? (
          <p className="m-0 rounded-md bg-[#e3f4e8] px-3 py-2 text-sm text-[#1d6b37]">Vendia ne voit pas de changement sur l’article. Comparez vous-même avant de garder.</p>
        ) : null}
        {error ? (
          <p role="alert" className="m-0 rounded-md bg-[#fdeceb] px-3 py-2 text-sm text-[#a1281b]">
            {error}
          </p>
        ) : null}
        {busy ? (
          <p role="status" className="m-0 flex items-center gap-2 text-sm text-subtle">
            <span className="inline-block size-3 shrink-0 animate-spin rounded-full border-2 border-pin border-t-transparent" />
            {busy}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {result?.same ? (
            <Button variant="primary" disabled={busy != null} onClick={() => void keep()}>
              Garder cette photo
            </Button>
          ) : null}
          <Button variant={result?.same ? "secondary" : "primary"} disabled={busy != null || editing || !saved || !photo} onClick={() => void generate()}>
            {result ? "Réessayer" : "Changer le fond"}
          </Button>
          {done && !result ? (
            <Button disabled={busy != null} onClick={() => void revert()}>
              Revenir à l’original
            </Button>
          ) : null}
        </div>
        <p className="m-0 text-xs text-subtle">Environ 3 centimes par essai. Vinted n’autorise pas la retouche dans ses règles : une annonce peut être refusée.</p>
      </div>
    </div>
  );
}
