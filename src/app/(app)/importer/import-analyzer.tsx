"use client";

import { whenFr } from "@/lib/text/when";
import { plural } from "@/lib/text/plural";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { IconImport } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { resolveTakenAt, type RawExifDates, type ResolvedDate } from "@/lib/photos/exif-date";
import { readRawExif, sha256Hex } from "@/lib/photos/exif-read";
import { blobToBase64, makeVersions, rotateVersions, shrinkToJpeg, type PhotoVersions } from "@/lib/photos/decode";
import type { TwinSuggestion } from "@/lib/vision/twins";

interface TwinFound {
  /** Vêtement de la séance concerné, ou photo seule (en attente). */
  groupKey?: string;
  photoId?: string;
  target: { kind: "group"; key: string } | { kind: "item"; itemId: string; code: string; title: string | null };
  confidence: number;
  reason: string;
}
import { CONFIDENCE_REVIEW_THRESHOLD, describeReason, proposeGroups } from "@/lib/photos/grouping";
import {
  describeGarment,
  lookalikes,
  mergeInto,
  mergeWithPrevious,
  moveMany,
  movePhoto,
  newGroupFrom,
  newGroupKey,
  restorePhoto,
  setMain,
  shiftPhoto,
  splitAt,
  trashMany,
  trashPhoto,
  type EditableGroup,
  type GroupingState,
} from "@/lib/photos/group-edit";
import { runVision, VisionError } from "@/lib/vision/client";
import { useWakeLock } from "@/lib/photos/wake-lock";
import { clearDraft, loadDraft, saveDraft, type ImportDraft } from "@/lib/photos/draft-store";
import { PhotoTile } from "./photo-tile";
import { SelectionBar } from "./selection-bar";
import { NEW_ITEM, TargetSelect, targetsFor, type ItemChoice } from "./target-select";
import { checkPhotos, photoCheckSentence } from "@/lib/domain/photo-check";
import { guessCategoryWithTitle } from "@/lib/catalog/vinted";

/**
 * Import d'une séance, entièrement dans le navigateur à cette étape :
 * 1. lecture EXIF sur l'original (date de prise de vue), empreinte anti-doublon ;
 * 2. versions réduites (vignette, affichage, analyse) ;
 * 3. groupes proposés par date, puis remplacés par la reconnaissance visuelle ;
 * 4. corrections à la main (glisser-déposer, séparer, fusionner, corbeille).
 */

export interface PreparedPhoto {
  id: string; // empreinte SHA-256 du fichier original
  name: string;
  bytes: number;
  date: ResolvedDate;
  model?: string;
  /** Valeurs EXIF sources (dates, appareil ; jamais le GPS). */
  exif: RawExifDates;
  versions?: PhotoVersions;
  thumbUrl?: string;
  error?: string;
}

type VisionStatus =
  | { state: "idle" }
  | { state: "running"; done: number; total: number }
  | { state: "done" }
  | { state: "off"; message: string }
  | { state: "error"; message: string };

const TRASH_KEY = "__corbeille__";
const NEW_GROUP_KEY = "__nouveau_vetement__";
const ACCEPTED = /\.(heic|heif|jpe?g|png)$/i;
/** iPhone : la pellicule envoie parfois des noms sans extension ; le type suffit alors. */
const isPhoto = (f: File) => ACCEPTED.test(f.name) || /^image\/(heic|heif|jpeg|png)$/i.test(f.type);
const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Paris" });
const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Paris" });

const SOURCE_LABEL: Record<string, string> = {
  exif_original: "EXIF d’origine",
  exif_digitized: "EXIF numérisation",
  manuelle: "Saisie à la main",
  absente: "Aucune",
};

function dateGroups(photos: PreparedPhoto[], expected: number | undefined): GroupingState {
  const r = proposeGroups(
    photos.map((p) => ({ id: p.id, takenAt: p.date.takenAt, dateStatus: p.date.status })),
    { expectedGroups: expected, gapSeconds: 45 },
  );
  return {
    trash: [],
    groups: r.groups.map(
      (g): EditableGroup => ({
        key: newGroupKey(),
        photoIds: g.photoIds,
        confidence: g.confidence,
        source: "date",
        notes: g.reasons.map(describeReason),
      }),
    ),
  };
}

/** La marque du lot complète les vêtements dont aucune étiquette n'a été lue. */
function withBrand(state: GroupingState, brand: string): GroupingState {
  const b = brand.trim();
  if (!b) return state;
  return {
    ...state,
    groups: state.groups.map((g) =>
      g.info?.brand
        ? g
        : { ...g, info: { type: "", audience: null, color: null, size: null, material: null, distinctive: null, defects: [], ...g.info, brand: b } },
    ),
  };
}

export function ImportAnalyzer({
  onReady,
  brands = [],
  awaiting = [],
  existing = [],
}: {
  brands?: string[];
  onReady?: (input: {
    photos: PreparedPhoto[];
    grouping: GroupingState;
    unplaced: string[];
    onTarget: (groupKey: string, itemId: string | null) => void;
  }) => React.ReactNode;
  /** Articles saisis sans photo, et articles déjà enregistrés (pour y ajouter des photos). */
  awaiting?: ItemChoice[];
  existing?: ItemChoice[];
}) {
  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [duplicates, setDuplicates] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [expected, setExpected] = useState<string>("");
  const [defaultBrand, setDefaultBrand] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const [grouping, setGrouping] = useState<GroupingState>({ groups: [], trash: [] });
  const [vision, setVision] = useState<VisionStatus>({ state: "idle" });
  const [preview, setPreview] = useState<{ id: string; url: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const lastPicked = useRef<string | null>(null);
  const moveInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** Séance non envoyée retrouvée sur cet appareil, proposée à la reprise. */
  const [restorable, setRestorable] = useState<ImportDraft | null>(null);
  const [saved, setSaved] = useState<"idle" | "ok" | "echec">("idle");
  /** Vêtements déjà vus (plus haut dans la séance ou déjà en stock), d'après l'IA : de simples propositions. */
  const [twins, setTwins] = useState<{ state: "idle" | "running" | "done" | "error"; list: TwinFound[]; message?: string }>({ state: "idle", list: [] });

  // Libère les images en mémoire quand on quitte la page ou recommence.
  const photosRef = useRef<PreparedPhoto[]>([]);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => p.thumbUrl && URL.revokeObjectURL(p.thumbUrl)), []);

  /** Remet une photo à l'endroit : les trois versions sont réencodées, rien n'est encore envoyé. */
  const rotate = useCallback(async (id: string, degrees: 90 | 180 | 270) => {
    const current = photosRef.current.find((p) => p.id === id);
    if (!current?.versions) return;
    const versions = await rotateVersions(current.versions, degrees);
    const thumbUrl = URL.createObjectURL(versions.thumb);
    setPhotos((list) =>
      list.map((p) => {
        if (p.id !== id) return p;
        if (p.thumbUrl) URL.revokeObjectURL(p.thumbUrl);
        return { ...p, versions, thumbUrl };
      }),
    );
    // Garde la référence à jour tout de suite (rotations en série).
    photosRef.current = photosRef.current.map((p) => (p.id === id ? { ...p, versions, thumbUrl } : p));
  }, []);

  // Une séance non envoyée est restée sur cet appareil (onglet fermé, coupure) ?
  useEffect(() => {
    let cancelled = false;
    void loadDraft().then((d) => {
      if (!cancelled && d && photosRef.current.length === 0) setRestorable(d);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sauvegarde automatique sur cet appareil tant que rien n'est envoyé.
  const visionDone = vision.state === "done";
  useEffect(() => {
    if (photos.length === 0) return;
    const timer = setTimeout(() => {
      void saveDraft({
        savedAt: new Date().toISOString(),
        photos: photos.map((p) => ({ id: p.id, name: p.name, bytes: p.bytes, date: p.date, model: p.model, exif: p.exif, versions: p.versions, error: p.error })),
        grouping,
        expected,
        defaultBrand,
        visionDone,
      }).then((ok) => setSaved(ok ? "ok" : "echec"));
    }, 800);
    return () => clearTimeout(timer);
  }, [photos, grouping, expected, defaultBrand, visionDone]);

  // Avertit avant de fermer l'onglet avec des photos pas encore envoyées.
  useEffect(() => {
    if (photos.length === 0) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [photos.length]);

  // Glisser une photo vers le bas ou le haut de l'écran fait défiler la page tout seul.
  useEffect(() => {
    let speed = 0;
    let frame = 0;
    const loop = () => {
      if (speed !== 0) window.scrollBy(0, speed);
      frame = speed !== 0 ? requestAnimationFrame(loop) : 0;
    };
    const onOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("text/x-photo-id")) return;
      const zone = Math.min(140, window.innerHeight / 4);
      const fromTop = e.clientY;
      const fromBottom = window.innerHeight - e.clientY;
      speed = fromTop < zone ? -Math.ceil(((zone - fromTop) / zone) * 28) : fromBottom < zone ? Math.ceil(((zone - fromBottom) / zone) * 28) : 0;
      if (speed !== 0 && !frame) frame = requestAnimationFrame(loop);
    };
    const stop = () => {
      speed = 0;
    };
    document.addEventListener("dragover", onOver);
    document.addEventListener("dragend", stop);
    document.addEventListener("drop", stop);
    return () => {
      speed = 0;
      cancelAnimationFrame(frame);
      document.removeEventListener("dragover", onOver);
      document.removeEventListener("dragend", stop);
      document.removeEventListener("drop", stop);
    };
  }, []);

  const resume = useCallback((draft: ImportDraft) => {
    const list = draft.photos.map((p) => ({ ...p, thumbUrl: p.versions ? URL.createObjectURL(p.versions.thumb) : undefined }));
    setPhotos(list);
    photosRef.current = list;
    setGrouping(draft.grouping);
    setExpected(draft.expected);
    setDefaultBrand(draft.defaultBrand);
    setVision(draft.visionDone ? { state: "done" } : { state: "idle" });
    setRestorable(null);
  }, []);

  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  /** Ordre chronologique, photos sans date à la fin. */
  const chronological = useMemo(
    () => [...photos].sort((a, b) => (a.date.takenAt ?? "~").localeCompare(b.date.takenAt ?? "~")).map((p) => p.id),
    [photos],
  );
  const expectedNumber = Number.parseInt(expected, 10) > 0 ? Number.parseInt(expected, 10) : undefined;

  /** Demande à l'IA quels vêtements de la séance ont déjà été vus. Rien n'est fusionné ni rattaché sans clic. */
  const findTwins = useCallback(async (groups: EditableGroup[], singles: string[] = []) => {
    if (groups.length < 1) return;
    setTwins({ state: "running", list: [] });
    try {
      const all = photosRef.current;
      const find = (id: string) => all.find((p) => p.id === id);
      const shown = groups.slice(0, 40);
      // Poids de la requête limité : plus de photos par vêtement quand la séance est petite.
      const perGroup = shown.length <= 15 ? 3 : shown.length <= 25 ? 2 : 1;
      const payload = await Promise.all(
        shown.map(async (g, i) => {
          const main = g.photoIds[0];
          // Photo d'ensemble d'abord, puis les détails qui distinguent deux vêtements proches (étiquettes, coutures, délavage).
          const rank = (id: string) => ["ensemble", "dos", "etiquette_marque", "detail", "etiquette_taille", "defaut", "mesure"].indexOf(g.views?.[id] ?? "detail");
          const others = g.photoIds.filter((id) => id !== main).sort((a, b) => rank(a) - rank(b));
          const ids = [main, ...others].slice(0, perGroup);
          const images = await Promise.all(
            ids.flatMap((id) => {
              const blob = find(id)?.versions?.analysis;
              return blob ? [shrinkToJpeg(blob, perGroup === 1 ? 640 : 512).then(blobToBase64)] : [];
            }),
          );
          return { n: i + 1, takenAt: find(main)?.date.takenAt ?? null, label: describeGarment(g.info), photos: images };
        }),
      );
      // Photos seules : souvent l'ensemble d'un vêtement dont les autres photos sont ailleurs.
      const loose = singles.slice(0, Math.max(0, 40 - shown.length));
      const singlesPayload = await Promise.all(
        loose.map(async (id, k) => {
          const blob = find(id)?.versions?.analysis;
          return { n: shown.length + k + 1, takenAt: find(id)?.date.takenAt ?? null, label: null, single: true, photos: blob ? [await blobToBase64(await shrinkToJpeg(blob, 512))] : [] };
        }),
      );
      const response = await fetch("/api/vision/doublons", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ groups: [...payload, ...singlesPayload].filter((g) => g.photos.length > 0) }),
      });
      const json = (await response.json().catch(() => null)) as { twins?: TwinSuggestion[]; error?: string } | null;
      if (!response.ok || !json?.twins) throw new Error(json?.error ?? "Recherche des doublons impossible.");
      const list = json.twins.flatMap((t): TwinFound[] => {
        const g = shown[t.group - 1];
        const single = g ? undefined : loose[t.group - 1 - shown.length];
        if (!g && !single) return [];
        const who = g ? { groupKey: g.key } : { photoId: single };
        if (t.target.kind === "item") return [{ ...who, target: t.target, confidence: t.confidence, reason: t.reason }];
        const into = shown[t.target.n - 1];
        return into ? [{ ...who, target: { kind: "group" as const, key: into.key }, confidence: t.confidence, reason: t.reason }] : [];
      });
      setTwins({ state: "done", list });
    } catch (error) {
      setTwins({ state: "error", list: [], message: error instanceof Error ? error.message : "Recherche des doublons impossible." });
    }
  }, []);

  const launchVision = useCallback(async (list: PreparedPhoto[], expectedGarments: number | undefined, brand?: string) => {
    const dated = [...list]
      .filter((p) => p.date.takenAt && p.date.status !== "absente" && p.date.status !== "invalide" && p.versions)
      .sort((a, b) => a.date.takenAt!.localeCompare(b.date.takenAt!));
    if (dated.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setVision({ state: "running", done: 0, total: dated.length });
    try {
      const result = await runVision(
        dated.map((p) => ({ id: p.id, takenAt: p.date.takenAt, analysis: p.versions!.analysis })),
        { expectedGarments, defaultBrand: brand, signal: controller.signal, onProgress: (done, total) => setVision({ state: "running", done, total }) },
      );
      // Une photo seule ne fait pas un vêtement crédible (souvent une photo oubliée
      // d'un article déjà créé) : elle part en attente, jamais rangée d'office.
      const kept = result.groups.filter((g) => g.photoIds.length > 1);
      setGrouping({ groups: kept, trash: result.offTopic });
      setVision({ state: "done" });
      const inKept = new Set([...kept.flatMap((g) => g.photoIds), ...result.offTopic]);
      void findTwins(kept, list.filter((p) => !inKept.has(p.id) && p.versions).map((p) => p.id));
      // Photos prises de travers : l'analyse indique comment les remettre droites.
      for (const [id, degrees] of Object.entries(result.rotations)) await rotate(id, degrees).catch(() => undefined);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof VisionError && error.code === "non_configure") setVision({ state: "off", message: error.message });
      else setVision({ state: "error", message: error instanceof Error ? error.message : "Analyse interrompue." });
    }
  }, [rotate, findTwins]);

  /**
   * Prépare des photos. Par défaut, une nouvelle séance remplace l'ancienne.
   * `append` : ajoutées à la séance en cours (téléphone : deuxième sélection dans la pellicule, photo prise sur le moment).
   * `stampNow` : photo prise à l'instant dans Vendia. L'appareil photo du navigateur n'écrit pas
   * d'EXIF ; l'heure d'arrivée est alors l'heure réelle de la prise (à quelques secondes près).
   */
  const analyze = useCallback(
    async (files: File[], opts: { append?: boolean; stampNow?: boolean } = {}) => {
      const list = files.filter(isPhoto);
      if (list.length === 0) return;
      abortRef.current?.abort();
      setRestorable(null);
      const base = opts.append ? photosRef.current : [];
      if (!opts.append) photosRef.current.forEach((p) => p.thumbUrl && URL.revokeObjectURL(p.thumbUrl));
      setVision({ state: "idle" });
      setGrouping({ groups: [], trash: [] });
      setTwins({ state: "idle", list: [] });
      setSelected([]);
      setProgress({ done: 0, total: list.length });
      const seen = new Set<string>(base.map((p) => p.id));
      const results: PreparedPhoto[] = [];
      const dups: string[] = [];
      const arrivedAt = Date.now();
      // Deux par deux : le décodage HEIC est lourd, l'interface doit rester fluide.
      for (let i = 0; i < list.length; i += 2) {
        const batch = await Promise.all(
          list.slice(i, i + 2).map(async (file) => {
            const buffer = await file.arrayBuffer();
            // EXIF lues sur l'original, AVANT toute conversion.
            const [hash, raw] = await Promise.all([sha256Hex(buffer), readRawExif(buffer)]);
            return { file, hash, raw };
          }),
        );
        for (const [k, { file, hash, raw }] of batch.entries()) {
          if (seen.has(hash)) {
            dups.push(file.name);
            continue;
          }
          seen.add(hash);
          let date = resolveTakenAt(raw);
          if (opts.stampNow && !date.takenAt) {
            // Une milliseconde d'écart par photo pour garder l'ordre de prise.
            date = { takenAt: new Date(arrivedAt + i + k).toISOString(), source: "manuelle", status: "ok", note: "Heure de la prise dans Vendia" };
          }
          const photo: PreparedPhoto = { id: hash, name: file.name, bytes: file.size, date, model: raw.Model, exif: raw };
          try {
            photo.versions = await makeVersions(file);
            photo.thumbUrl = URL.createObjectURL(photo.versions.thumb);
          } catch {
            photo.error = "aperçu impossible";
          }
          results.push(photo);
        }
        setProgress({ done: Math.min(i + 2, list.length), total: list.length });
      }
      const all = [...base, ...results];
      setPhotos(all);
      photosRef.current = all;
      setDuplicates(dups);
      setGrouping(dateGroups(all, expectedNumber));
      void launchVision(all, expectedNumber, defaultBrand);
    },
    [expectedNumber, defaultBrand, launchVision],
  );

  const placed = new Set(grouping.groups.flatMap((g) => g.photoIds));
  const unplaced = chronological.filter((id) => !placed.has(id) && !grouping.trash.includes(id));
  const similar = useMemo(() => lookalikes(grouping.groups), [grouping.groups]);
  const targets = useMemo(() => targetsFor(grouping.groups, awaiting), [grouping.groups, awaiting]);
  const setTarget = useCallback(
    (groupKey: string, itemId: string | null) =>
      setGrouping((s) => ({ ...s, groups: s.groups.map((g) => (g.key === groupKey ? { ...g, targetItemId: itemId } : g)) })),
    [],
  );
  /** Ordre d'affichage (vêtements puis attente puis corbeille) : pour Maj + clic. */
  const displayOrder = [...grouping.groups.flatMap((g) => g.photoIds), ...unplaced, ...grouping.trash];
  const pick = (id: string, range: boolean) => {
    const anchor = lastPicked.current;
    setSelected((sel) => {
      if (range && anchor) {
        const a = displayOrder.indexOf(anchor);
        const b = displayOrder.indexOf(id);
        if (a >= 0 && b >= 0) {
          const span = displayOrder.slice(Math.min(a, b), Math.max(a, b) + 1);
          return [...new Set([...sel, ...span])];
        }
      }
      return sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
    });
    lastPicked.current = id;
  };
  /** Sélection dans l'ordre chronologique, pour garder l'ordre des photos. */
  const selectedInOrder = chronological.filter((id) => selected.includes(id));
  const toReview = grouping.groups.filter((g) => g.confidence < CONFIDENCE_REVIEW_THRESHOLD).length;

  const onDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.types.includes("text/x-photo-id")) return;
    void analyze(Array.from(e.dataTransfer.files));
  };

  const dropOnGroup = (key: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("text/x-photo-id")) return;
      e.preventDefault();
      setDropTarget(key);
    },
    onDragLeave: () => setDropTarget((k) => (k === key ? null : k)),
    onDrop: (e: React.DragEvent) => {
      const id = e.dataTransfer.getData("text/x-photo-id");
      setDropTarget(null);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      const before = (e.target as HTMLElement).closest<HTMLElement>("[data-photo-id]")?.dataset.photoId;
      // Photo glissée parmi d'autres cochées : toute la sélection suit.
      const many = selected.includes(id) && selected.length > 1 ? selectedInOrder : null;
      if (many) setSelected([]);
      if (key === TRASH_KEY) setGrouping((s) => (many ? trashMany(s, many) : trashPhoto(s, id)));
      else if (key === NEW_GROUP_KEY) setGrouping((s) => newGroupFrom(s, many ?? [id]));
      else if (many) setGrouping((s) => moveMany(s, many, key));
      else setGrouping((s) => movePhoto(s, id, key, before && before !== id ? before : undefined));
    },
  });

  const tile = (id: string, group: EditableGroup | null, index: number, groupIndex: number) => {
    const p = byId.get(id);
    if (!p) return null;
    const inTrash = grouping.trash.includes(id);
    return (
      <PhotoTile
        key={id}
        photoId={id}
        url={p.thumbUrl}
        name={p.name}
        time={p.date.takenAt ? timeFmt.format(new Date(p.date.takenAt)) : undefined}
        view={group?.views?.[id]}
        main={group != null && index === 0}
        warning={p.error ?? (p.date.status !== "ok" ? "date incertaine" : undefined)}
        onOpen={() => p.versions && setPreview({ id, url: URL.createObjectURL(p.versions.display) })}
        onRotate={p.versions ? () => void rotate(id, 90) : undefined}
        selected={selected.includes(id)}
        onSelect={(range) => pick(id, range)}
        actions={
          inTrash
            ? [{ label: "Restaurer", title: "Remettre la photo dans sa série", onClick: () => setGrouping((s) => restorePhoto(s, id, chronological)) }]
            : group
              ? [
                  {
                    label: "⇄",
                    title: "Déplacer vers le vêtement n°… (tapez le numéro)",
                    onClick: () => {
                      setSelected((sel) => (sel.includes(id) ? sel : [id]));
                      lastPicked.current = id;
                      setTimeout(() => moveInputRef.current?.focus(), 0);
                    },
                  },
                  { label: "←", title: "Vers le vêtement précédent", disabled: groupIndex === 0, onClick: () => setGrouping((s) => shiftPhoto(s, id, -1)) },
                  { label: "✂", title: "Nouveau vêtement à partir de cette photo", disabled: index === 0, onClick: () => setGrouping((s) => splitAt(s, id)) },
                  { label: "★", title: "Photo principale", disabled: index === 0, onClick: () => setGrouping((s) => setMain(s, id)) },
                  { label: "🗑", title: "Écarter (corbeille)", onClick: () => setGrouping((s) => trashPhoto(s, id)) },
                  {
                    label: "→",
                    title: "Vers le vêtement suivant",
                    disabled: groupIndex === grouping.groups.length - 1,
                    onClick: () => setGrouping((s) => shiftPhoto(s, id, 1)),
                  },
                ]
              : [
                  {
                    label: "Nouveau vêtement",
                    title: "Créer un vêtement avec cette photo",
                    onClick: () =>
                      setGrouping((s) => ({
                        ...s,
                        groups: [...s.groups, { key: newGroupKey(), photoIds: [id], confidence: 1, source: "manuel", notes: [] }],
                      })),
                  },
                  { label: "🗑", title: "Écarter (corbeille)", onClick: () => setGrouping((s) => trashPhoto(s, id)) },
                ]
        }
      />
    );
  };

  const busy = progress != null && progress.done < progress.total;
  // Écran allumé pendant la préparation et l'analyse : un iPhone verrouillé met tout en pause.
  useWakeLock(busy || vision.state === "running");
  const undated = photos.filter((p) => !p.date.takenAt).length;

  return (
    <div className={cn("flex flex-col gap-4", selected.length > 0 && "pb-28")}>
      {restorable && photos.length === 0 ? (
        <Card className="border-pin">
          <CardTitle aside="rien n’a encore été envoyé en ligne">Séance non terminée retrouvée sur cet appareil</CardTitle>
          <p className="m-0 mb-3 text-sm">
            {plural(restorable.photos.length, "photo(s)")}, {plural(restorable.grouping.groups.length, "vêtement(s)")}, gardée{" "}
            {whenFr(new Date(restorable.savedAt))}. Vous pouvez la reprendre là où vous l’aviez laissée.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => resume(restorable)}>
              Reprendre cette séance
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                void clearDraft();
                setRestorable(null);
              }}
            >
              L’abandonner
            </Button>
          </div>
        </Card>
      ) : null}
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("text/x-photo-id")) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDropFiles}
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 text-center transition-colors",
          photos.length ? "py-6" : "py-12",
          dragOver ? "border-pin bg-pin-soft" : "border-line-strong bg-surface",
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-lg bg-pin-soft text-pin-ink">
          <IconImport size={22} />
        </span>
        {/* PC : glisser-déposer. Téléphone : pellicule ou appareil photo. */}
        <p className="m-0 hidden text-[15px] font-semibold md:block">{photos.length ? "Déposez une autre séance pour recommencer" : "Déposez un dossier ou des photos ici"}</p>
        <p className="m-0 text-[15px] font-semibold md:hidden">
          {photos.length ? "Une photo oubliée ? Ajoutez-la à la séance" : "Choisissez les photos de la séance dans votre pellicule"}
        </p>
        <p className="m-0 hidden text-sm text-subtle md:block">HEIC, JPEG ou PNG · plusieurs centaines de photos à la fois</p>
        <p className="m-0 text-sm text-subtle md:hidden">
          {photos.length
            ? "Elles rejoignent la séance en cours, à leur heure de prise de vue."
            : "Touchez « Sélectionner » en haut de la pellicule, puis glissez le doigt sur les photos pour en prendre plusieurs d’un coup. Les photos sont réduites sur le téléphone avant l’envoi."}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".heic,.heif,.jpg,.jpeg,.png,image/*"
          className="sr-only"
          onChange={(e) => {
            void analyze(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <input
          ref={addRef}
          type="file"
          multiple
          accept=".heic,.heif,.jpg,.jpeg,.png,image/*"
          className="sr-only"
          onChange={(e) => {
            void analyze(Array.from(e.target.files ?? []), { append: true });
            e.target.value = "";
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            void analyze(Array.from(e.target.files ?? []), { append: true, stampNow: true });
            e.target.value = "";
          }}
        />
        <div className="hidden md:block">
          <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
            Choisir des fichiers
          </Button>
        </div>
        <div className="flex w-full flex-col gap-2 md:hidden">
          {photos.length ? (
            <>
              <Button variant="primary" onClick={() => addRef.current?.click()} disabled={busy}>
                Ajouter des photos de la pellicule
              </Button>
              <Button onClick={() => cameraRef.current?.click()} disabled={busy}>
                Prendre une photo maintenant
              </Button>
              <Button variant="ghost" onClick={() => inputRef.current?.click()} disabled={busy}>
                Recommencer avec une autre séance
              </Button>
            </>
          ) : (
            <>
              <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
                Choisir mes photos
              </Button>
              <Button onClick={() => cameraRef.current?.click()} disabled={busy}>
                Prendre une photo maintenant
              </Button>
            </>
          )}
        </div>
        {busy ? (
          <p className="m-0 text-sm text-subtle tabular-nums" aria-live="polite">
            Préparation des photos… {progress.done} / {progress.total}
          </p>
        ) : null}
      </div>

      {photos.length > 0 ? (
        <>
          <Card>
            <CardTitle aside={`${plural(photos.length, "photo(s)")} · triées par date de prise de vue`}>Séance analysée</CardTitle>
            <WeightLine photos={photos} />
            {undated > 0 && undated >= photos.length / 2 ? (
              <p role="alert" className="m-0 mb-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
                {plural(undated, "photo(s)")} sur {photos.length} sont arrivées sans heure de prise de vue : elles ne peuvent pas être regroupées toutes seules et restent « En
                attente ». Sur iPhone, choisissez-les dans la pellicule (pas dans « Fichiers ») ; si ça recommence, envoyez-les depuis le PC comme avant.
              </p>
            ) : null}
            <div className="flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
                Nombre de vêtements (facultatif)
                <input
                  inputMode="numeric"
                  value={expected}
                  onChange={(e) => setExpected(e.target.value.replace(/\D/g, ""))}
                  placeholder="ex. 5"
                  className="h-[38px] w-40 rounded-md border border-line-strong bg-surface px-3 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
                Marque de tout le lot (facultatif)
                <input
                  value={defaultBrand}
                  onChange={(e) => setDefaultBrand(e.target.value)}
                  placeholder="ex. Zara"
                  list="marques-lot"
                  className="h-[38px] w-48 rounded-md border border-line-strong bg-surface px-3 text-sm"
                />
                <datalist id="marques-lot">
                  {brands.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </label>
              <Button onClick={() => void launchVision(photos, expectedNumber, defaultBrand)} disabled={vision.state === "running"}>
                Relancer la reconnaissance
              </Button>
              <Button variant="ghost" onClick={() => setGrouping(dateGroups(photos, expectedNumber))}>
                Regrouper par date seulement
              </Button>
              <Button variant="ghost" onClick={() => void findTwins(grouping.groups, unplaced)} disabled={twins.state === "running" || grouping.groups.length === 0}>
                {twins.state === "running" ? "Recherche des doublons…" : "Chercher les vêtements déjà vus"}
              </Button>
            </div>
            <VisionBanner status={vision} />
            {twins.state === "done" ? (
              <p className="m-0 mt-2 text-sm">
                {twins.list.length
                  ? `${plural(twins.list.length, "vêtement(s)")} ${twins.list.length > 1 ? "semblent déjà vus" : "semble déjà vu"} plus haut dans la séance ou dans votre stock : regardez les encadrés orange et décidez d’un clic.`
                  : "Aucun vêtement en double repéré, ni dans la séance ni dans votre stock."}
              </p>
            ) : twins.state === "error" ? (
              <p className="m-0 mt-2 text-sm text-warn-ink">{twins.message}</p>
            ) : null}
            {saved === "ok" ? (
              <p className="m-0 mt-2 text-xs text-subtle">Séance gardée sur cet appareil : si l’onglet se ferme, vous la retrouverez ici. Rien n’est en ligne avant l’envoi.</p>
            ) : saved === "echec" ? (
              <p className="m-0 mt-2 text-xs text-warn-ink">Le navigateur refuse de garder la séance sur cet appareil : ne fermez pas l’onglet avant d’avoir envoyé.</p>
            ) : null}
            {duplicates.length > 0 ? (
              <p className="m-0 mt-3 rounded-md border border-line bg-sunken px-3 py-2 text-sm">
                {plural(duplicates.length, "doublon(s) ignoré(s)")} : {duplicates.join(", ")}
              </p>
            ) : null}
            {grouping.groups.length > 0 ? (
              <p className="m-0 mt-3 text-sm">
                <strong>{plural(grouping.groups.length, "vêtement(s)")}</strong>
                {toReview ? <span className="text-warn-ink"> · {toReview} à vérifier (en orange)</span> : <span className="text-pin-ink"> · tout semble cohérent</span>}
                {expectedNumber && expectedNumber !== grouping.groups.length ? (
                  <span className="text-warn-ink"> · vous en annonciez {expectedNumber}</span>
                ) : null}
              </p>
            ) : null}
            <p className="m-0 mt-2 text-xs text-subtle">
              Pour corriger : glissez une photo d’un vêtement à l’autre, ou survolez-la pour la déplacer (← →), commencer un nouveau vêtement (✂), la
              choisir comme photo principale (★), la tourner (↻) ou l’écarter (🗑). Plus rapide : cochez une ou plusieurs photos (Maj + clic pour une série), tapez le numéro du vêtement et Entrée. La marque du lot s’applique aux vêtements sans marque lue.
            </p>
          </Card>

          {unplaced.length > 0 ? (
            <Card className="border-warn-line">
              <CardTitle aside="photos seules ou sans date fiable : jamais rangées d’office">En attente</CardTitle>
              <p className="m-0 mb-3 text-sm text-muted">
                Glissez-les dans un vêtement ci-dessous, ou faites-en un nouveau vêtement. Sinon elles partent dans « Photos à trier », où « Chercher
                l’article » retrouve l’article déjà créé auquel elles appartiennent (vous validez).
              </p>
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2 p-0">
                {unplaced.map((id) => tile(id, null, 0, -1))}
              </ul>
              {twins.list
                .filter((t) => t.photoId && unplaced.includes(t.photoId))
                .map((t) => {
                  const id = t.photoId!;
                  const name = byId.get(id)?.name ?? "Photo";
                  const intoIndex = t.target.kind === "group" ? grouping.groups.findIndex((x) => x.key === (t.target as { key: string }).key) : -1;
                  if (t.target.kind === "group" && intoIndex < 0) return null;
                  return (
                    <div key={id} className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-1.5 text-sm">
                      <span>
                        {name} : sans doute {t.target.kind === "group" ? `le vêtement ${intoIndex + 1}` : `l’article ${t.target.code}${t.target.title ? ` · ${t.target.title}` : ""}`}
                        <span className="block text-xs text-muted">{t.reason} · {Math.round(t.confidence * 100)} %</span>
                      </span>
                      {t.target.kind === "group" ? (
                        <Button className="h-7 px-2 text-xs" onClick={() => setGrouping((s) => moveMany(s, [id], (t.target as { key: string }).key))}>
                          La ranger dans le vêtement {intoIndex + 1}
                        </Button>
                      ) : (
                        <Button
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            const itemId = (t.target as { itemId: string }).itemId;
                            setGrouping((s) => {
                              const next = newGroupFrom(s, [id]);
                              return { ...next, groups: next.groups.map((g) => (g.photoIds.length === 1 && g.photoIds[0] === id ? { ...g, targetItemId: itemId } : g)) };
                            });
                          }}
                        >
                          L’ajouter à {t.target.code}
                        </Button>
                      )}
                    </div>
                  );
                })}
            </Card>
          ) : null}

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_210px]">
          <section className="flex min-w-0 flex-col gap-3" aria-label="Vêtements proposés">
            {grouping.groups.map((g, gi) => {
              const aiTwin = twins.list.find((t) => t.groupKey === g.key);
              // Sans recherche IA, simple ressemblance type + couleur.
              const twinKey = aiTwin ? (aiTwin.target.kind === "group" ? aiTwin.target.key : undefined) : twins.state === "done" ? undefined : similar.get(g.key);
              const twinIndex = twinKey ? grouping.groups.findIndex((x) => x.key === twinKey) : -1;
              const twinItem = aiTwin?.target.kind === "item" ? aiTwin.target : null;
              const review = g.confidence < CONFIDENCE_REVIEW_THRESHOLD;
              const summary = describeGarment(g.info);
              const first = byId.get(g.photoIds[0])?.date.takenAt;
              const last = byId.get(g.photoIds.at(-1)!)?.date.takenAt;
              return (
                <Card
                  key={g.key}
                  id={`vetement-${g.key}`}
                  {...dropOnGroup(g.key)}
                  className={cn(review && "border-warn-line", dropTarget === g.key && "border-pin bg-pin-soft")}
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="m-0 text-[15px] font-semibold">Vêtement {gi + 1}</h3>
                    {summary ? <span className="text-sm font-[550] text-ink">{summary}</span> : null}
                    <span className="text-xs text-subtle">
                      {plural(g.photoIds.length, "photo(s)")}
                      {first && last ? ` · ${timeFmt.format(new Date(first))} → ${timeFmt.format(new Date(last))}` : ""}
                    </span>
                    <span className={cn("ml-auto rounded-sm border px-2 py-0.5 text-xs font-[550]", review ? "tone-orange" : "tone-green")}>
                      {g.source === "manuel" || g.confidence === 1
                        ? "Vérifié par vous"
                        : `${review ? "À vérifier" : "Confiance élevée"} · ${Math.round(g.confidence * 100)} %`}
                    </span>
                    {gi > 0 ? (
                      <Button className="h-7 px-2 text-xs" onClick={() => setGrouping((s) => mergeWithPrevious(s, g.key))}>
                        Fusionner avec le précédent
                      </Button>
                    ) : null}
                  </div>
                  {onReady && (awaiting.length > 0 || existing.length > 0) ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      Destination :
                      <TargetSelect
                        label={`Article pour le vêtement ${gi + 1}`}
                        value={targets[g.key] ?? NEW_ITEM}
                        onChange={(v) => setTarget(g.key, v === NEW_ITEM ? null : v)}
                        awaiting={awaiting}
                        existing={existing}
                        className="h-7 max-w-[320px] rounded-md border border-line-strong bg-surface px-1.5 text-xs"
                      />
                      {targets[g.key] && targets[g.key] !== NEW_ITEM && !awaiting.some((a) => a.id === targets[g.key]) ? (
                        <span className="text-pin-ink">les photos s’ajouteront à cet article déjà enregistré</span>
                      ) : null}
                    </div>
                  ) : null}
                  {g.info?.distinctive || g.info?.material || g.info?.defects.length ? (
                    <p className="m-0 mt-1 text-xs text-muted">
                      {[g.info.distinctive, g.info.material, g.info.defects.length ? `défauts : ${g.info.defects.join(", ")}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                  {g.notes.length ? <p className={cn("m-0 mt-1 text-xs", review ? "text-warn-ink" : "text-subtle")}>{g.notes.join(" · ")}</p> : null}
                  {photoGap(g, targets[g.key]) ? (
                    <p className="m-0 mt-1 text-xs text-warn-ink">
                      📷 Photos à compléter · {photoGap(g, targets[g.key])}. L’article sera créé quand même, et signalé jusqu’à ce que vous ajoutiez les photos ou cliquiez « C’est bon comme ça ».
                    </p>
                  ) : null}
                  {twinKey && twinIndex >= 0 ? (
                    <div className="m-0 mt-2 flex flex-wrap items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-1.5 text-sm">
                      <span>
                        {aiTwin ? `Sans doute le même vêtement que le vêtement ${twinIndex + 1}` : `Ressemble beaucoup au vêtement ${twinIndex + 1}`} (photos prises à un autre moment ?)
                        {aiTwin ? <span className="block text-xs text-muted">{aiTwin.reason} · {Math.round(aiTwin.confidence * 100)} %</span> : null}
                      </span>
                      <Button className="h-7 px-2 text-xs" onClick={() => setGrouping((s) => mergeInto(s, g.key, twinKey))}>
                        Ajouter ses photos au vêtement {twinIndex + 1}
                      </Button>
                    </div>
                  ) : null}
                  {twinItem && targets[g.key] !== twinItem.itemId ? (
                    <div className="m-0 mt-2 flex flex-wrap items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-1.5 text-sm">
                      <span>
                        Sans doute déjà en stock : {twinItem.code}
                        {twinItem.title ? ` · ${twinItem.title}` : ""}
                        <span className="block text-xs text-muted">{aiTwin!.reason} · {Math.round(aiTwin!.confidence * 100)} %</span>
                      </span>
                      <Button className="h-7 px-2 text-xs" onClick={() => setTarget(g.key, twinItem.itemId)}>
                        Ajouter ses photos à {twinItem.code}
                      </Button>
                    </div>
                  ) : null}
                  <ul className="m-0 mt-3 grid list-none grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2 p-0">
                    {g.photoIds.map((id, i) => tile(id, g, i, gi))}
                  </ul>
                </Card>
              );
            })}
          </section>
          <GroupRail
            groups={grouping.groups}
            thumb={(id) => byId.get(id)?.thumbUrl}
            selectedCount={selected.length}
            dropTarget={dropTarget}
            flagged={new Set([...twins.list.flatMap((t) => (t.groupKey ? [t.groupKey] : [])), ...grouping.groups.filter((g) => g.confidence < CONFIDENCE_REVIEW_THRESHOLD).map((g) => g.key)])}
            dropProps={dropOnGroup}
            newKey={NEW_GROUP_KEY}
            trashKey={TRASH_KEY}
            onPick={(key) => {
              if (selected.length) {
                if (key === TRASH_KEY) setGrouping((st) => trashMany(st, selectedInOrder));
                else if (key === NEW_GROUP_KEY) setGrouping((st) => newGroupFrom(st, selectedInOrder));
                else setGrouping((st) => moveMany(st, selectedInOrder, key));
                setSelected([]);
              } else if (key !== TRASH_KEY && key !== NEW_GROUP_KEY) {
                document.getElementById(`vetement-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
          />
          </div>

          {grouping.trash.length > 0 ? (
            <Card {...dropOnGroup(TRASH_KEY)}>
              <CardTitle aside="rien n’est supprimé : restaurez une photo d’un clic">Corbeille · {plural(grouping.trash.length, "photo(s)")}</CardTitle>
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2 p-0 opacity-80">
                {grouping.trash.map((id) => tile(id, null, 0, -1))}
              </ul>
            </Card>
          ) : null}

          {onReady && grouping.groups.length > 0 && vision.state !== "running" ? onReady({ photos, grouping: withBrand(grouping, defaultBrand), unplaced, onTarget: setTarget }) : null}

          <details className="rounded-lg border border-line bg-surface px-5 py-3 text-sm">
            <summary className="cursor-pointer font-[550]">Détail des dates lues</summary>
            <table className="mt-3 w-full border-collapse text-xs">
              <thead>
                <tr className="text-left text-subtle">
                  <th className="py-1.5 pr-3 font-[550]">Fichier</th>
                  <th className="py-1.5 pr-3 font-[550]">Prise de vue</th>
                  <th className="py-1.5 pr-3 font-[550]">Source de la date</th>
                  <th className="py-1.5 pr-3 font-[550]">Appareil</th>
                  <th className="py-1.5 pr-3 font-[550]">Original (reste sur le PC)</th>
                  <th className="py-1.5 font-[550]">Envoyé en ligne</th>
                </tr>
              </thead>
              <tbody>
                {chronological.map((id) => {
                  const p = byId.get(id)!;
                  return (
                    <tr key={p.id} className="border-t border-line">
                      <td className="py-1.5 pr-3 font-mono">{p.name}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{p.date.takenAt ? dateTimeFmt.format(new Date(p.date.takenAt)) : "—"}</td>
                      <td className="py-1.5 pr-3">
                        {SOURCE_LABEL[p.date.source]}
                        {p.date.note ? <span className="text-warn-ink"> · {p.date.note}</span> : null}
                      </td>
                      <td className="py-1.5 pr-3">{p.model ?? "—"}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{mo(p.bytes)}</td>
                      <td className="py-1.5 tabular-nums">
                        {p.versions ? `${Math.round((p.versions.display.size + p.versions.thumb.size) / 1024)} Ko` : "—"}
                      </td>
                    </tr>
                  );
                })}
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
            <li>Reconnaissance visuelle : les photos du même vêtement sont regroupées d’après la couleur, les logos et les étiquettes.</li>
            <li>Vous vérifiez et corrigez d’un geste, puis les articles sont créés avec leurs photos.</li>
          </ol>
        </Card>
      )}

      {selected.length > 0 ? (
        <SelectionBar
          count={selected.length}
          groupCount={grouping.groups.length}
          inputRef={moveInputRef}
          onMove={(index) => {
            const key = grouping.groups[index]?.key;
            if (key) setGrouping((st) => moveMany(st, selectedInOrder, key));
            setSelected([]);
          }}
          onNewGroup={() => {
            setGrouping((st) => newGroupFrom(st, selectedInOrder));
            setSelected([]);
          }}
          onTrash={() => {
            setGrouping((st) => trashMany(st, selectedInOrder));
            setSelected([]);
          }}
          onClear={() => setSelected([])}
        />
      ) : null}
      {preview ? (
        <div
          role="dialog"
          aria-label="Aperçu"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => {
            URL.revokeObjectURL(preview.url);
            setPreview(null);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- image locale (objet Blob) */}
          <img src={preview.url} alt={byId.get(preview.id)?.name ?? ""} className="max-h-full max-w-full rounded-md object-contain" />
        </div>
      ) : null}
    </div>
  );
}

function VisionBanner({ status }: { status: VisionStatus }) {
  if (status.state === "idle") return null;
  if (status.state === "running") {
    return (
      <p className="m-0 mt-3 rounded-md border border-line bg-pin-soft px-3 py-2 text-sm text-pin-ink" aria-live="polite">
        Reconnaissance des vêtements en cours… {status.done} / {status.total} photos. En attendant, voici un premier regroupement par date.
      </p>
    );
  }
  if (status.state === "done") {
    return (
      <p className="m-0 mt-3 rounded-md border border-line bg-pin-soft px-3 py-2 text-sm text-pin-ink">
        Vêtements reconnus d’après les photos (couleur, logos, étiquettes) et leur ordre de prise de vue.
      </p>
    );
  }
  return (
    <p className="m-0 mt-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
      {status.message} Regroupement par date seulement : vérifiez bien chaque vêtement.
    </p>
  );
}

const mo = (bytes: number) => `${(bytes / 1_048_576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;

/** Poids des originaux (restent sur le PC) face au poids réellement envoyé en ligne. */
function WeightLine({ photos }: { photos: PreparedPhoto[] }) {
  const original = photos.reduce((n, p) => n + p.bytes, 0);
  const ready = photos.filter((p) => p.versions);
  const sent = ready.reduce((n, p) => n + p.versions!.display.size + p.versions!.thumb.size, 0);
  if (ready.length === 0) return null;
  return (
    <p className="m-0 mb-3 text-sm text-muted" data-testid="poids">
      Originaux : <strong>{mo(original)}</strong> (ils restent sur votre appareil) · envoyé en ligne : <strong>{mo(sent)}</strong>, soit environ{" "}
      {Math.round(sent / ready.length / 1024)} Ko par photo, vignette comprise ({Math.round(original / Math.max(sent, 1))} fois plus léger).
    </p>
  );
}

/**
 * Colonne fixe à droite : tous les vêtements en miniature. On y dépose une
 * photo sans faire défiler la page, ou on clique pour y envoyer la sélection
 * (sans sélection, le clic amène au vêtement).
 */
/** Vues manquantes d'un vêtement qui deviendra un nouvel article (null si rien à dire). */
function photoGap(g: EditableGroup, target: string | undefined): string | null {
  if (target && target !== NEW_ITEM) return null;
  const check = checkPhotos({
    views: g.photoIds.map((id) => g.views?.[id] ?? null),
    defects: g.info?.defects.length ?? 0,
    sizeLabel: g.info?.size ?? null,
    categoryKey: guessCategoryWithTitle(g.info?.type, g.info?.title, g.info?.audience),
    complete: false,
  });
  return check.needsWork ? photoCheckSentence(check) : null;
}

function GroupRail({
  groups,
  thumb,
  selectedCount,
  dropTarget,
  flagged,
  dropProps,
  newKey,
  trashKey,
  onPick,
}: {
  groups: EditableGroup[];
  thumb: (photoId: string) => string | undefined;
  selectedCount: number;
  dropTarget: string | null;
  flagged: Set<string>;
  dropProps: (key: string) => React.HTMLAttributes<HTMLElement>;
  newKey: string;
  trashKey: string;
  onPick: (key: string) => void;
}) {
  const row = "flex w-full items-center gap-2 rounded-md border px-1.5 py-1 text-left text-xs transition-colors";
  return (
    <aside className="sticky top-3 hidden max-h-[calc(100dvh-1.5rem)] flex-col gap-1 overflow-y-auto rounded-lg border border-line bg-surface p-2 lg:flex" aria-label="Déposer vers un vêtement">
      <p className="m-0 px-1 pb-1 text-[11px] text-subtle">
        {selectedCount ? `Cliquez un vêtement pour y mettre ${plural(selectedCount, "photo(s)")}` : "Glissez une photo ici, ou cliquez pour aller au vêtement"}
      </p>
      {groups.map((g, i) => {
        const url = g.photoIds[0] ? thumb(g.photoIds[0]) : undefined;
        return (
          <button
            key={g.key}
            type="button"
            {...dropProps(g.key)}
            onClick={() => onPick(g.key)}
            className={cn(row, dropTarget === g.key ? "border-pin bg-pin-soft" : selectedCount ? "border-line hover:border-pin" : "border-transparent hover:bg-sunken")}
          >
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element -- image locale (objet Blob)
              <img src={url} alt="" className="size-9 shrink-0 rounded object-cover" draggable={false} />
            ) : (
              <span className="size-9 shrink-0 rounded bg-placeholder" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-[550]">
                {i + 1}
                {flagged.has(g.key) ? <span className="ml-1 text-warn-ink">●</span> : null}
              </span>
              <span className="block truncate text-subtle">{describeGarment(g.info)?.split(" · ")[0] ?? plural(g.photoIds.length, "photo(s)")}</span>
            </span>
            <span className="text-subtle tabular-nums">{g.photoIds.length}</span>
          </button>
        );
      })}
      <button type="button" {...dropProps(newKey)} onClick={() => onPick(newKey)} className={cn(row, "mt-1 border-dashed", dropTarget === newKey ? "border-pin bg-pin-soft" : "border-line-strong")}>
        ✂ Nouveau vêtement
      </button>
      <button type="button" {...dropProps(trashKey)} onClick={() => onPick(trashKey)} className={cn(row, "border-dashed", dropTarget === trashKey ? "border-pin bg-pin-soft" : "border-line-strong")}>
        🗑 Corbeille
      </button>
    </aside>
  );
}
