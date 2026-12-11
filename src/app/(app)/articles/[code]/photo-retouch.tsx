"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { analyze, defaultSettings, downscale, MAX_ANGLE, parseSettings, render, SETTING_HELP, type Pixels, type RetouchAnalysis, type RetouchSettings } from "@/lib/photos/retouch";
import { autoRetouch, blobToPixels, dropRetouch, encodeRetouched, pixelsToCanvas, saveRetouch } from "@/lib/photos/retouch-render";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/database.types";

export interface RetouchablePhoto {
  id: string;
  name: string;
  displayPath: string | null;
  /** Lien vers l'original (jamais modifié). */
  originalUrl: string | null;
  retouch: Json | null;
}

const TOGGLES: { key: "light" | "color" | "straighten" | "crop" | "background"; label: string }[] = [
  { key: "light", label: "Lumière" },
  { key: "color", label: "Couleur de la lumière" },
  { key: "straighten", label: "Redresser" },
  { key: "crop", label: "Recadrer" },
  { key: "background", label: "Fond plus calme" },
];

async function fetchBlob(url: string): Promise<Blob> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error("Photo introuvable, rechargez la page.");
  return r.blob();
}

/**
 * Écran de retouche d'une photo : avant / après côte à côte, un réglage
 * d'intensité et cinq interrupteurs. L'original reste intact : on peut
 * revenir dessus à tout moment.
 */
export function PhotoRetouch({
  photo,
  others,
  onClose,
  onSaved,
}: {
  photo: RetouchablePhoto;
  /** Les autres photos de l'article, pour « appliquer à toutes ». */
  others: RetouchablePhoto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [src, setSrc] = useState<Pixels | null>(null);
  const [analysis, setAnalysis] = useState<RetouchAnalysis | null>(null);
  const [settings, setSettings] = useState<RetouchSettings | null>(null);
  const [busy, setBusy] = useState<string | null>("Chargement de la photo…");
  const [error, setError] = useState<string | null>(null);
  const [applyAll, setApplyAll] = useState(false);
  const before = useRef<HTMLCanvasElement>(null);
  const after = useRef<HTMLCanvasElement>(null);
  const already = useMemo(() => parseSettings(photo.retouch), [photo.retouch]);

  // Chargement : original, analyse, réglages (ceux enregistrés, sinon conseillés).
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!photo.originalUrl) throw new Error("Photo introuvable, rechargez la page.");
        const pixels = await blobToPixels(await fetchBlob(photo.originalUrl));
        const a = analyze(pixels);
        if (!alive) return;
        setSrc(pixels);
        setAnalysis(a);
        setSettings(already ?? defaultSettings(a));
        setBusy(null);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Photo illisible.");
        setBusy(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [photo.originalUrl, already]);

  // Aperçu léger (900 px) recalculé à chaque réglage.
  const preview = useMemo(() => (src ? downscale(src, 900) : null), [src]);
  useEffect(() => {
    if (!preview || before.current == null) return;
    pixelsToCanvas(preview, before.current);
  }, [preview]);
  useEffect(() => {
    if (!preview || !analysis || !settings || after.current == null) return;
    const id = requestAnimationFrame(() => {
      if (after.current) pixelsToCanvas(render(preview, analysis, settings), after.current);
    });
    return () => cancelAnimationFrame(id);
  }, [preview, analysis, settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const set = (patch: Partial<RetouchSettings>) => setSettings((s) => (s ? { ...s, ...patch } : s));
  const autoAngle = analysis?.angle ?? 0;
  const angle = settings ? (settings.angle ?? autoAngle) : 0;

  const save = async () => {
    if (!src || !analysis || !settings || !photo.displayPath) return;
    setError(null);
    const supabase = createClient();
    try {
      setBusy("Retouche en pleine taille…");
      const files = await encodeRetouched(render(src, analysis, settings));
      const r = await saveRetouch(supabase, { id: photo.id, displayPath: photo.displayPath }, files, settings);
      if (r.error) throw new Error(r.error);
      if (applyAll) {
        const { angle: _ignored, ...shared } = settings;
        void _ignored;
        for (const [i, other] of others.entries()) {
          if (!other.originalUrl || !other.displayPath) continue;
          setBusy(`Autres photos : ${i + 1} sur ${others.length}…`);
          const done = await autoRetouch(await fetchBlob(other.originalUrl), shared);
          const r2 = await saveRetouch(supabase, { id: other.id, displayPath: other.displayPath }, done, done.settings);
          if (r2.error) throw new Error(r2.error);
        }
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Retouche non enregistrée.");
    } finally {
      setBusy(null);
    }
  };

  const revert = async () => {
    if (!photo.displayPath) return;
    setBusy("Retour à l’original…");
    const r = await dropRetouch(createClient(), { id: photo.id, displayPath: photo.displayPath });
    setBusy(null);
    if (r.error) setError(r.error);
    else onSaved();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Retoucher la photo" className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/80 p-3 sm:p-6">
      <div className="flex max-h-full w-full max-w-[1200px] flex-col overflow-y-auto rounded-lg bg-surface shadow-xl lg:flex-row lg:overflow-hidden">
        <div className="grid shrink-0 grid-cols-2 gap-2 bg-sunken p-3 lg:min-h-0 lg:flex-1 lg:shrink">
          {[
            { ref: before, label: "Avant (original, gardé)" },
            { ref: after, label: "Après" },
          ].map((v) => (
            <figure key={v.label} className="m-0 flex min-h-0 flex-col gap-1.5">
              <figcaption className="text-xs font-[550] text-subtle">{v.label}</figcaption>
              <div className="flex min-h-[200px] flex-1 items-center justify-center overflow-hidden rounded-md bg-placeholder">
                <canvas ref={v.ref} className="max-h-[42vh] max-w-full object-contain lg:max-h-[75vh]" style={{ width: "auto", height: "auto" }} />
              </div>
            </figure>
          ))}
        </div>

        <div className="flex w-full shrink-0 flex-col gap-3 p-4 lg:w-[360px] lg:overflow-y-auto">
          <div>
            <h2 className="m-0 text-lg font-[650]">Retouche douce</h2>
            <p className="m-0 text-sm text-muted">On corrige la prise de vue, jamais le vêtement : ni filtre, ni lissage, ni défaut gommé.</p>
          </div>

          {analysis ? (
            <ul className="m-0 list-none rounded-md bg-sunken p-2.5 text-xs text-muted">
              {analysis.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          ) : null}

          {settings ? (
            <>
              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-sm font-[550]">
                  Intensité <span className="tabular-nums">{Math.round(settings.intensity * 100)} %</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(settings.intensity * 100)}
                  onChange={(e) => set({ intensity: Number(e.target.value) / 100 })}
                  className="accent-pin"
                />
                <span className="text-xs text-subtle">{SETTING_HELP.intensity}</span>
              </label>

              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {TOGGLES.map((t) => {
                  const needsGarment = t.key === "crop" || t.key === "background";
                  const off = needsGarment && !analysis?.garmentFound;
                  return (
                    <li key={t.key}>
                      <label className={cn("flex items-start gap-2", off && "opacity-50")}>
                        <input type="checkbox" className="mt-1 accent-pin" checked={!off && settings[t.key]} disabled={off} onChange={(e) => set({ [t.key]: e.target.checked })} />
                        <span>
                          <span className="block text-sm font-[550]">{t.label}</span>
                          <span className="block text-xs text-subtle">{off ? "Pas possible sur un gros plan : le vêtement remplit la photo." : SETTING_HELP[t.key]}</span>
                        </span>
                      </label>
                      {t.key === "straighten" && settings.straighten ? (
                        <label className="mt-1.5 ml-6 flex flex-col gap-1">
                          <span className="flex justify-between text-xs text-muted">
                            Angle {settings.angle === null ? "(trouvé tout seul)" : "(à la main)"}
                            <span className="tabular-nums">{angle.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}°</span>
                          </span>
                          <input
                            type="range"
                            min={-MAX_ANGLE}
                            max={MAX_ANGLE}
                            step={0.1}
                            value={angle}
                            onChange={(e) => set({ angle: Number(e.target.value) })}
                            className="accent-pin"
                          />
                          {settings.angle !== null ? (
                            <button type="button" className="self-start text-xs text-pin underline" onClick={() => set({ angle: null })}>
                              Reprendre l’angle trouvé ({autoAngle.toLocaleString("fr-FR")}°)
                            </button>
                          ) : null}
                        </label>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              {others.length > 0 ? (
                <label className="flex items-start gap-2 rounded-md border border-line p-2.5 text-sm">
                  <input type="checkbox" className="mt-1 accent-pin" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} />
                  <span>
                    {others.length === 1 ? "Mêmes réglages sur l’autre photo de l’article" : `Mêmes réglages sur les ${others.length} autres photos de l’article`}
                    <span className="block text-xs text-subtle">Chaque photo garde son propre angle et son propre cadrage.</span>
                  </span>
                </label>
              ) : null}
            </>
          ) : null}

          {error ? (
            <p role="alert" className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
              {error}
            </p>
          ) : null}
          {busy ? (
            <p className="m-0 text-sm text-subtle" aria-live="polite">
              {busy}
            </p>
          ) : null}

          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <Button variant="primary" onClick={() => void save()} disabled={!settings || busy != null}>
              Enregistrer la retouche
            </Button>
            {already ? (
              <Button onClick={() => void revert()} disabled={busy != null}>
                Revenir à l’original
              </Button>
            ) : null}
            <Button variant="ghost" onClick={onClose} disabled={busy != null}>
              Fermer
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
