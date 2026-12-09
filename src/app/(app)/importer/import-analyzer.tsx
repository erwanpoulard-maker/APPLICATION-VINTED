"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { IconImport } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { resolveTakenAt, type ResolvedDate } from "@/lib/photos/exif-date";
import { readRawExif, sha256Hex } from "@/lib/photos/exif-read";
import { CONFIDENCE_REVIEW_THRESHOLD, describeReason, formatGap, proposeGroups } from "@/lib/photos/grouping";

/**
 * Étape 1 de l'import, entièrement dans le navigateur : lecture EXIF,
 * empreinte anti-doublon, tri chronologique et proposition de groupes.
 * Rien n'est envoyé au serveur à ce stade (l'envoi des versions WebP arrive en V1).
 */

interface Analyzed {
  id: string; // empreinte SHA-256
  name: string;
  bytes: number;
  date: ResolvedDate;
  model?: string;
}

const ACCEPTED = /\.(heic|heif|jpe?g|png)$/i;
const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Paris" });
const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Paris" });

const SOURCE_LABEL: Record<string, string> = {
  exif_original: "EXIF d’origine",
  exif_digitized: "EXIF numérisation",
  manuelle: "Saisie à la main",
  absente: "Aucune",
};

export function ImportAnalyzer() {
  const [photos, setPhotos] = useState<Analyzed[]>([]);
  const [duplicates, setDuplicates] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [expected, setExpected] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const analyze = useCallback(async (files: File[]) => {
    const list = files.filter((f) => ACCEPTED.test(f.name));
    setProgress({ done: 0, total: list.length });
    const seen = new Set<string>();
    const results: Analyzed[] = [];
    const dups: string[] = [];
    // Par petits lots : l'interface reste fluide même avec plusieurs centaines de photos.
    for (let i = 0; i < list.length; i += 4) {
      const batch = await Promise.all(
        list.slice(i, i + 4).map(async (file) => {
          const buffer = await file.arrayBuffer();
          const [hash, raw] = await Promise.all([sha256Hex(buffer), readRawExif(buffer)]);
          return { file, hash, raw };
        }),
      );
      for (const { file, hash, raw } of batch) {
        if (seen.has(hash)) {
          dups.push(file.name);
          continue;
        }
        seen.add(hash);
        results.push({ id: hash, name: file.name, bytes: file.size, date: resolveTakenAt(raw), model: raw.Model });
      }
      setProgress({ done: Math.min(i + 4, list.length), total: list.length });
    }
    setPhotos(results);
    setDuplicates(dups);
  }, []);

  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const expectedGroups = Number.parseInt(expected, 10);
  const grouping = useMemo(
    () =>
      proposeGroups(
        photos.map((p) => ({ id: p.id, takenAt: p.date.takenAt, dateStatus: p.date.status })),
        { expectedGroups: Number.isFinite(expectedGroups) && expectedGroups > 0 ? expectedGroups : undefined, gapSeconds: 45 },
      ),
    [photos, expectedGroups],
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    void analyze(Array.from(e.dataTransfer.files));
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
          dragOver ? "border-pin bg-pin-soft" : "border-line-strong bg-surface",
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-lg bg-pin-soft text-pin-ink">
          <IconImport size={22} />
        </span>
        <p className="m-0 text-[15px] font-semibold">Déposez un dossier ou des photos ici</p>
        <p className="m-0 text-sm text-subtle">HEIC, JPEG ou PNG · plusieurs centaines de photos à la fois</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".heic,.heif,.jpg,.jpeg,.png,image/*"
          className="sr-only"
          onChange={(e) => void analyze(Array.from(e.target.files ?? []))}
        />
        <Button variant="primary" onClick={() => inputRef.current?.click()}>
          Choisir des fichiers
        </Button>
        {progress && progress.done < progress.total ? (
          <p className="m-0 text-sm text-subtle tabular-nums" aria-live="polite">
            Lecture des dates… {progress.done} / {progress.total}
          </p>
        ) : null}
      </div>

      {photos.length > 0 ? (
        <>
          <Card>
            <CardTitle aside={`${photos.length} photo(s) · triées par date de prise de vue`}>Séance analysée</CardTitle>
            <div className="flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
                Nombre d’articles saisis pour cette séance
                <input
                  inputMode="numeric"
                  value={expected}
                  onChange={(e) => setExpected(e.target.value.replace(/\D/g, ""))}
                  placeholder="ex. 5"
                  className="h-[38px] w-40 rounded-md border border-line-strong bg-surface px-3 text-sm"
                />
              </label>
              <p className="m-0 max-w-xl text-xs text-subtle">
                {grouping.mode === "nombre_articles"
                  ? "Coupure aux plus grands écarts entre photos, guidée par le nombre d’articles."
                  : "Sans nombre d’articles, une nouvelle série commence après 45 s d’écart. Indiquer le nombre d’articles donne un résultat plus fiable."}
              </p>
            </div>
            {duplicates.length > 0 ? (
              <p className="m-0 mt-3 rounded-md border border-line bg-sunken px-3 py-2 text-sm">
                {duplicates.length} doublon(s) ignoré(s) : {duplicates.join(", ")}
              </p>
            ) : null}
            {grouping.undated.length > 0 ? (
              <p className="m-0 mt-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
                {grouping.undated.length} photo(s) sans date de prise de vue :{" "}
                {grouping.undated.map((id) => byId.get(id)?.name).join(", ")}. Elles sont mises de côté, vous les placerez à la main.
              </p>
            ) : null}
          </Card>

          <section className="flex flex-col gap-3" aria-label="Groupes proposés">
            {grouping.groups.map((g) => {
              const review = g.confidence < CONFIDENCE_REVIEW_THRESHOLD;
              return (
                <Card key={g.position} className={cn(review && "border-warn-line")}>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="m-0 text-[15px] font-semibold">Vêtement {g.position}</h3>
                    <span className="text-xs text-subtle">
                      {g.photoIds.length} photo(s) · {timeFmt.format(new Date(g.startAt))} → {timeFmt.format(new Date(g.endAt))}
                      {g.gapBefore != null ? ` · ${formatGap(g.gapBefore)} après la série précédente` : ""}
                    </span>
                    <span
                      className={cn(
                        "ml-auto rounded-sm border px-2 py-0.5 text-xs font-[550]",
                        review ? "tone-orange" : "tone-green",
                      )}
                    >
                      {review ? "À vérifier" : "Confiance élevée"} · {Math.round(g.confidence * 100)} %
                    </span>
                  </div>
                  <p className="m-0 mt-1 text-xs text-subtle">{g.reasons.map(describeReason).join(" · ")}</p>
                  <ul className="m-0 mt-3 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-0">
                    {g.photoIds.map((id) => {
                      const p = byId.get(id)!;
                      return (
                        <li key={id} className="rounded-md border border-line bg-sunken px-2.5 py-2 text-xs">
                          <span className="block truncate font-mono font-[550]">{p.name}</span>
                          <span className="text-subtle tabular-nums">{p.date.takenAt ? timeFmt.format(new Date(p.date.takenAt)) : "—"}</span>
                          {p.date.status !== "ok" ? <span className="ml-1 text-warn-ink">· date incertaine</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              );
            })}
          </section>

          <details className="rounded-lg border border-line bg-surface px-5 py-3 text-sm">
            <summary className="cursor-pointer font-[550]">Détail des dates lues</summary>
            <table className="mt-3 w-full border-collapse text-xs">
              <thead>
                <tr className="text-left text-subtle">
                  <th className="py-1.5 pr-3 font-[550]">Fichier</th>
                  <th className="py-1.5 pr-3 font-[550]">Prise de vue</th>
                  <th className="py-1.5 pr-3 font-[550]">Source de la date</th>
                  <th className="py-1.5 pr-3 font-[550]">Appareil</th>
                  <th className="py-1.5 font-[550]">Taille</th>
                </tr>
              </thead>
              <tbody>
                {[...photos]
                  .sort((a, b) => (a.date.takenAt ?? "z").localeCompare(b.date.takenAt ?? "z"))
                  .map((p) => (
                    <tr key={p.id} className="border-t border-line">
                      <td className="py-1.5 pr-3 font-mono">{p.name}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{p.date.takenAt ? dateTimeFmt.format(new Date(p.date.takenAt)) : "—"}</td>
                      <td className="py-1.5 pr-3">
                        {SOURCE_LABEL[p.date.source]}
                        {p.date.note ? <span className="text-warn-ink"> · {p.date.note}</span> : null}
                      </td>
                      <td className="py-1.5 pr-3">{p.model ?? "—"}</td>
                      <td className="py-1.5 tabular-nums">{(p.bytes / 1_048_576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <Card>
          <CardTitle>Ce qui se passe à l’import</CardTitle>
          <ol className="m-0 flex flex-col gap-2 pl-5 text-sm text-muted">
            <li>Lecture EXIF : date de prise de vue d’origine, jamais la date du fichier Windows.</li>
            <li>Doublons : une photo déjà importée est signalée, pas réimportée (empreinte du fichier).</li>
            <li>Regroupement proposé par vêtement, avec un indice de confiance, à confirmer.</li>
            <li>
              Compression en WebP 1600 px et vignette 400 px, puis envoi <span className="text-subtle">(V1)</span>.
            </li>
          </ol>
        </Card>
      )}
    </div>
  );
}
