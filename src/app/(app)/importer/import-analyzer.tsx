"use client";

import { whenFr } from "@/lib/text/when";
import { plural } from "@/lib/text/plural";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Trait } from "@/components/ui/icons";
import { teinte } from "@/lib/revers/champs";
import { calme } from "@/lib/ui/mouvement";
import { fichiersDeposes } from "@/lib/photos/depot";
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
import { TableSeance, couleurDuRang, type Decor, type PhaseSeance } from "./table-seance";
import { PhotoTile } from "./photo-tile";
import { SelectionBar } from "./selection-bar";
import { direArticle, NEW_ITEM, TargetSelect, targetsFor, type ItemChoice } from "./target-select";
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
const heureFmt = { format: (d: Date) => hm.format(d).replace(":", " h ") };
const hm = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" });
const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Paris" });

const SOURCE_LABEL: Record<string, string> = {
  exif_original: "Appareil photo",
  exif_digitized: "Appareil photo (numérisation)",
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
  decor = [],
}: {
  brands?: string[];
  decor?: Decor[];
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
  /** Photos déjà prêtes pendant la préparation : elles tombent sur la table une à une. */
  const [arrivees, setArrivees] = useState<PreparedPhoto[]>([]);
  const [refus, setRefus] = useState<string | null>(null);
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
      setRefus(list.length || !files.length ? null : "Aucune photo là-dedans. Vendia lit les HEIC, les JPEG et les PNG.");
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
      setArrivees(base);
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
        setArrivees([...base, ...results]);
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
  /** L'article en stock que l'IA a reconnu, dit avec son numéro. */
  const nommer = (t: { itemId: string; title: string | null }) => direArticle(existing.find((e) => e.id === t.itemId) ?? t);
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
    // Une séance est déjà sur la table : les nouvelles photos la rejoignent, rien n'est perdu.
    void fichiersDeposes(e.dataTransfer).then((f) => analyze(f, { append: photosRef.current.length > 0 }));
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
                    label: <Trait name="deplacer" size={18} />,
                    title: "Déplacer vers le vêtement n°… (tapez le numéro)",
                    onClick: () => {
                      setSelected((sel) => (sel.includes(id) ? sel : [id]));
                      lastPicked.current = id;
                      setTimeout(() => moveInputRef.current?.focus(), 0);
                    },
                  },
                  { label: <Trait name="gauche" size={18} />, title: "Vers le vêtement précédent", disabled: groupIndex === 0, onClick: () => setGrouping((s) => shiftPhoto(s, id, -1)) },
                  { label: <Trait name="couper" size={18} />, title: "Nouveau vêtement à partir de cette photo", disabled: index === 0, onClick: () => setGrouping((s) => splitAt(s, id)) },
                  { label: <Trait name="etoile" size={18} />, title: "Photo principale", disabled: index === 0, onClick: () => setGrouping((s) => setMain(s, id)) },
                  { label: <Trait name="corbeille" size={18} />, title: "Écarter (corbeille)", onClick: () => setGrouping((s) => trashPhoto(s, id)) },
                  {
                    label: <Trait name="droite" size={18} />,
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
                  { label: <Trait name="corbeille" size={18} />, title: "Écarter (corbeille)", onClick: () => setGrouping((s) => trashPhoto(s, id)) },
                ]
        }
      />
    );
  };

  const busy = progress != null && progress.done < progress.total;
  // Écran allumé pendant la préparation et l'analyse : un iPhone verrouillé met tout en pause.
  useWakeLock(busy || vision.state === "running");
  const undated = photos.filter((p) => !p.date.takenAt).length;

  const voulue: PhaseSeance = busy ? "tas" : !photos.length ? "vide" : vision.state === "running" || !grouping.groups.length ? "heure" : "vetements";
  const [phase, setPhase] = useState<PhaseSeance>("vide");
  // Le temps de voir les photos se ranger par heure avant qu'elles ne rejoignent leur vêtement.
  useEffect(() => {
    if (voulue === phase) return;
    const t = setTimeout(() => setPhase(voulue), phase === "heure" && voulue === "vetements" && !calme() ? 1400 : 0);
    return () => clearTimeout(t);
  }, [voulue, phase]);
  const surTable = useMemo(
    () => (busy ? arrivees : chronological.map((id) => byId.get(id)!)).map((p) => ({ id: p.id, url: p.thumbUrl })),
    [busy, arrivees, chronological, byId],
  );
  const groupesTable = useMemo(
    () => grouping.groups.map((g) => ({ key: g.key, ids: g.photoIds, nom: describeGarment(g.info)?.replace(" · ", ", ") || null })),
    [grouping.groups],
  );
  const heures = chronological.flatMap((id) => byId.get(id)?.date.takenAt ?? []);
  const aller = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: calme() ? "auto" : "smooth", block: "start" });

  return (
    <div className={cn("rv-plein", selected.length > 0 && "pb-28")}>
      {restorable && photos.length === 0 && !busy ? (
        <div className="rv-appel" style={teinte("jaune")}>
          <div>
            <h2>Une séance vous attend</h2>
            <p>
              {plural(restorable.photos.length, "photo(s)")}, {plural(restorable.grouping.groups.length, "vêtement(s)")}, gardée {whenFr(new Date(restorable.savedAt))} sur cet appareil. Rien n’a encore été envoyé.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button variant="primary" className="rv-noir" onClick={() => resume(restorable)}>
              La reprendre
            </Button>
            <button
              type="button"
              className="rv-lien"
              onClick={() => {
                void clearDraft();
                setRestorable(null);
              }}
            >
              L’abandonner
            </button>
          </div>
        </div>
      ) : null}
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("text/x-photo-id")) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragOver(false)}
        onDrop={onDropFiles}
      >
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
        <TableSeance phase={phase} photos={surTable} groupes={groupesTable} decor={decor} survol={dragOver} onPanneau={(key) => aller(`vetement-${key}`)}>
          {busy ? (
            <>
              <div>
                <h1>Vos photos arrivent</h1>
                <p className="tabular-nums" aria-live="polite">
                  {progress!.done} sur {progress!.total}. Elles sont allégées ici, vos originaux ne bougent pas.
                </p>
              </div>
              <div className="rv-avance" aria-hidden="true">
                <i style={{ transform: `scaleX(${progress!.done / progress!.total})` }} />
              </div>
            </>
          ) : !photos.length ? (
            <>
              <div>
                <h1>
                  <span className="max-md:hidden">Lâchez vos photos ici</span>
                  <span className="md:hidden">Vos photos</span>
                </h1>
                <p>
                  <span className="max-md:hidden">Le dossier entier, ou les photos en vrac. Vendia retrouve les vêtements, vous vérifiez.</span>
                  <span className="md:hidden">Touchez « Sélectionner » dans la pellicule, puis glissez le doigt pour en prendre plusieurs d’un coup.</span> La position GPS n’est jamais gardée.
                </p>
                {refus ? (
                  <p role="alert" className="font-bold text-danger">
                    {refus}
                  </p>
                ) : null}
              </div>
              <div className="rv-d">
                <Button variant="primary" onClick={() => inputRef.current?.click()}>
                  Choisir des photos
                </Button>
                <Button className="md:hidden" onClick={() => cameraRef.current?.click()}>
                  Prendre une photo
                </Button>
              </div>
            </>
          ) : phase !== "vetements" ? (
            <div>
              <h1>{heures.length ? "Rangées par heure" : "Sans heure de prise de vue"}</h1>
              <p aria-live="polite">
                {heures.length > 1 ? `De ${heureFmt.format(new Date(heures[0]))} à ${heureFmt.format(new Date(heures.at(-1)!))}. ` : ""}
                {vision.state === "running" ? `Vendia cherche lesquelles montrent le même vêtement : ${vision.done} sur ${vision.total}.` : heures.length ? "" : "Formez vos vêtements juste en dessous."}
              </p>
            </div>
          ) : (
            <>
              <div>
                <h1>{plural(grouping.groups.length, "vêtement(s)")}</h1>
                <p>
                  {vision.state === "error" || vision.state === "off" ? `${vision.message} Rangés par heure seulement, regardez-les bien. ` : ""}
                  {toReview ? `${toReview} à vérifier. ` : vision.state === "done" ? "Tout semble cohérent. " : ""}
                  {expectedNumber && expectedNumber !== grouping.groups.length ? `Vous en annonciez ${expectedNumber}. ` : ""}
                  {unplaced.length ? `${plural(unplaced.length, "photo(s)")} sans vêtement. ` : ""}
                  {duplicates.length ? `${plural(duplicates.length, "photo(s)")} en double, ${duplicates.length > 1 ? "ignorées" : "ignorée"}.` : ""}
                </p>
                {refus ? (
                  <p role="alert" className="font-bold text-danger">
                    {refus}
                  </p>
                ) : null}
              </div>
              <div className="rv-d">
                <button type="button" className="rv-lien" onClick={() => addRef.current?.click()}>
                  Ajouter des photos
                </button>
                <button type="button" className="rv-lien" onClick={() => aller("seance")}>
                  Vérifier
                </button>
                <Button variant="primary" onClick={() => aller("creer")}>
                  {grouping.groups.length > 1 ? `Garder ces ${grouping.groups.length} vêtements` : "Garder ce vêtement"}
                </Button>
              </div>
            </>
          )}
        </TableSeance>
      </div>

      {photos.length > 0 ? (
        <div id="seance" className="rv-page scroll-mt-14">
          <Card>
            <CardTitle aside={plural(photos.length, "photo(s)")}>Vérifier la séance</CardTitle>
            {undated > 0 && undated >= photos.length / 2 ? (
              <p role="alert" className="m-0 mb-3 bg-jaune px-4 py-3 text-ink">
                {plural(undated, "photo(s)")} sur {photos.length} sont arrivées sans heure de prise de vue : elles ne peuvent pas être regroupées toutes seules et restent « En
                attente ». Sur iPhone, choisissez-les dans la pellicule (pas dans « Fichiers ») ; si ça recommence, envoyez-les depuis le PC comme avant.
              </p>
            ) : null}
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
              <p className="m-0 mt-1 text-sm text-subtle">Séance gardée sur cet appareil : si l’onglet se ferme, vous la retrouverez ici. Rien n’est en ligne avant l’envoi.</p>
            ) : saved === "echec" ? (
              <p className="m-0 mt-2 text-xs text-warn-ink">Le navigateur refuse de garder la séance sur cet appareil : ne fermez pas l’onglet avant d’avoir envoyé.</p>
            ) : null}
            <p className="m-0 mt-3 max-w-[60em]">
              Une photo est chez le mauvais vêtement ? Glissez-la chez le bon. Pour en déplacer plusieurs, cochez-les, tapez le numéro du vêtement, puis Entrée.
            </p>
            <details className="mt-4">
              <summary className="rv-lien cursor-pointer list-none">Mal regroupées ?</summary>
              <div className="mt-5 flex flex-col gap-4">
                <p className="m-0 max-w-[52em] text-subtle">Dites combien il y a de vêtements, puis relancez. La marque du lot remplit ceux dont l’étiquette n’a pas été lue.</p>
            <div className="flex flex-wrap items-end gap-4">
                  <label className="flex flex-col gap-1.5 text-sm font-bold">
                    Nombre de vêtements
                    <input
                      inputMode="numeric"
                      value={expected}
                      onChange={(e) => setExpected(e.target.value.replace(/\D/g, ""))}
                      placeholder="ex. 5"
                      className="w-40"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-bold">
                    Marque de tout le lot
                    <input
                      value={defaultBrand}
                      onChange={(e) => setDefaultBrand(e.target.value)}
                      placeholder="ex. Zara"
                      list="marques-lot"
                      className="w-48"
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
                <WeightLine photos={photos} />
              </div>
            </details>
          </Card>

          {unplaced.length > 0 ? (
            <Card>
              <CardTitle aside="photos seules ou sans date fiable : jamais rangées d’office">En attente</CardTitle>
              <p className="m-0 mb-3 text-sm text-muted">
                Glissez-les dans un vêtement ci-dessous, ou faites-en un nouveau vêtement. Sinon elles partent dans « Photos à trier », où « Chercher
                l’article » retrouve l’article déjà créé auquel elles appartiennent (vous validez).
              </p>
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 p-0">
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
                    <div key={id} className="mt-2 flex flex-wrap items-center gap-2 bg-jaune px-4 py-2.5">
                      <span>
                        {name} : sans doute {t.target.kind === "group" ? `le vêtement ${intoIndex + 1}` : `l’article ${nommer(t.target)}`}
                        <span className="block text-sm">{t.reason} · {Math.round(t.confidence * 100)} %</span>
                      </span>
                      {t.target.kind === "group" ? (
                        <Button className="rv-b" onClick={() => setGrouping((s) => moveMany(s, [id], (t.target as { key: string }).key))}>
                          La ranger dans le vêtement {intoIndex + 1}
                        </Button>
                      ) : (
                        <Button
                          className="rv-b"
                          onClick={() => {
                            const itemId = (t.target as { itemId: string }).itemId;
                            setGrouping((s) => {
                              const next = newGroupFrom(s, [id]);
                              return { ...next, groups: next.groups.map((g) => (g.photoIds.length === 1 && g.photoIds[0] === id ? { ...g, targetItemId: itemId } : g)) };
                            });
                          }}
                        >
                          L’ajouter à cet article
                        </Button>
                      )}
                    </div>
                  );
                })}
            </Card>
          ) : null}

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_230px] lg:gap-10">
          <section className="flex min-w-0 flex-col gap-12" aria-label="Vêtements proposés">
            {grouping.groups.map((g, gi) => {
              const aiTwin = twins.list.find((t) => t.groupKey === g.key);
              // Sans recherche IA, simple ressemblance type + couleur.
              const twinKey = aiTwin ? (aiTwin.target.kind === "group" ? aiTwin.target.key : undefined) : twins.state === "done" ? undefined : similar.get(g.key);
              const twinIndex = twinKey ? grouping.groups.findIndex((x) => x.key === twinKey) : -1;
              const twinItem = aiTwin?.target.kind === "item" ? aiTwin.target : null;
              const review = g.confidence < CONFIDENCE_REVIEW_THRESHOLD;
              const summary = describeGarment(g.info)?.replace(" · ", ", ");
              const first = byId.get(g.photoIds[0])?.date.takenAt;
              const last = byId.get(g.photoIds.at(-1)!)?.date.takenAt;
              return (
                <Card
                  key={g.key}
                  id={`vetement-${g.key}`}
                  {...dropOnGroup(g.key)}
                  className={cn("scroll-mt-20", dropTarget === g.key && "bg-pin-soft outline-4 outline-pin")}
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="rv-x grid size-12 place-items-center text-[26px]!" style={{ background: "var(--c)", color: "var(--ct)", ...teinte(couleurDuRang(gi)) }} aria-hidden="true">
                      {gi + 1}
                    </span>
                    <h3 className="m-0 text-[20px] font-bold">
                      <span className={summary ? "sr-only" : undefined}>Vêtement {gi + 1}</span> {summary}
                    </h3>
                    <span className="text-sm text-subtle">
                      {plural(g.photoIds.length, "photo(s)")}
                      {first && last ? `, ${heureFmt.format(new Date(first))}${heureFmt.format(new Date(first)) === heureFmt.format(new Date(last)) ? "" : ` à ${heureFmt.format(new Date(last))}`}` : ""}
                    </span>
                    <span className={cn("ml-auto px-3 py-1 text-sm font-bold", review ? "bg-jaune" : "bg-sunken")}>
                      {g.source === "manuel" || g.confidence === 1
                        ? "Vérifié par vous"
                        : `${review ? "À vérifier" : "Sûr"}, ${Math.round(g.confidence * 100)} %`}
                    </span>
                    {gi > 0 ? (
                      <button type="button" className="rv-lien" onClick={() => setGrouping((s) => mergeWithPrevious(s, g.key))}>
                        C’est le même que le {gi}
                      </button>
                    ) : null}
                  </div>
                  {onReady && (awaiting.length > 0 || existing.length > 0) ? (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                      Destination :
                      <TargetSelect
                        label={`Article pour le vêtement ${gi + 1}`}
                        value={targets[g.key] ?? NEW_ITEM}
                        onChange={(v) => setTarget(g.key, v === NEW_ITEM ? null : v)}
                        awaiting={awaiting}
                        existing={existing}
                        className="max-w-[340px]"
                      />
                      {targets[g.key] && targets[g.key] !== NEW_ITEM && !awaiting.some((a) => a.id === targets[g.key]) ? (
                        <span className="text-pin-ink">les photos s’ajouteront à cet article déjà enregistré</span>
                      ) : null}
                    </div>
                  ) : null}
                  {g.info?.distinctive || g.info?.material || g.info?.defects.length ? (
                    <p className="m-0 mt-2 text-sm text-muted">
                      {[g.info.distinctive, g.info.material, g.info.defects.length ? `défauts : ${g.info.defects.join(", ")}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                  {g.notes.length ? <p className={cn("m-0 mt-2 text-sm", review ? "text-warn-ink" : "text-subtle")}>{g.notes.join(" · ")}</p> : null}
                  {photoGap(g, targets[g.key]) ? (
                    <p className="m-0 mt-2 text-sm text-warn-ink">
                      Photos à compléter : {photoGap(g, targets[g.key])}. L’article sera créé quand même, et signalé jusqu’à ce que vous ajoutiez les photos ou cliquiez « C’est bon comme ça ».
                    </p>
                  ) : null}
                  {twinKey && twinIndex >= 0 ? (
                    <div className="m-0 mt-2 flex flex-wrap items-center gap-2 bg-jaune px-4 py-2.5">
                      <span>
                        {aiTwin ? `Sans doute le même vêtement que le vêtement ${twinIndex + 1}` : `Ressemble beaucoup au vêtement ${twinIndex + 1}`} (photos prises à un autre moment ?)
                        {aiTwin ? <span className="block text-sm">{aiTwin.reason} · {Math.round(aiTwin.confidence * 100)} %</span> : null}
                      </span>
                      <Button className="rv-b" onClick={() => setGrouping((s) => mergeInto(s, g.key, twinKey))}>
                        Ajouter ses photos au vêtement {twinIndex + 1}
                      </Button>
                    </div>
                  ) : null}
                  {twinItem && targets[g.key] !== twinItem.itemId ? (
                    <div className="m-0 mt-2 flex flex-wrap items-center gap-2 bg-jaune px-4 py-2.5">
                      <span>
                        Sans doute déjà en stock : {nommer(twinItem)}
                        <span className="block text-sm">{aiTwin!.reason} · {Math.round(aiTwin!.confidence * 100)} %</span>
                      </span>
                      <Button className="rv-b" onClick={() => setTarget(g.key, twinItem.itemId)}>
                        Ajouter ses photos à cet article
                      </Button>
                    </div>
                  ) : null}
                  <ul className="m-0 mt-3 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 p-0">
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
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3 p-0 opacity-80">
                {grouping.trash.map((id) => tile(id, null, 0, -1))}
              </ul>
            </Card>
          ) : null}

          {onReady && grouping.groups.length > 0 && vision.state !== "running" ? onReady({ photos, grouping: withBrand(grouping, defaultBrand), unplaced, onTarget: setTarget }) : null}

          <details className="text-sm">
            <summary className="rv-lien cursor-pointer list-none">Le détail des dates lues</summary>
            <table className="mt-3 w-full border-collapse text-xs">
              <thead>
                <tr className="text-left text-subtle">
                  <th className="py-1.5 pr-3 font-bold">Fichier</th>
                  <th className="py-1.5 pr-3 font-bold">Prise de vue</th>
                  <th className="py-1.5 pr-3 font-bold">Source de la date</th>
                  <th className="py-1.5 pr-3 font-bold">Appareil</th>
                  <th className="py-1.5 pr-3 font-bold">Original (reste sur le PC)</th>
                  <th className="py-1.5 font-bold">Envoyé en ligne</th>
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
        </div>
      ) : null}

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
          <img src={preview.url} alt={byId.get(preview.id)?.name ?? ""} className="max-h-full max-w-full object-contain" />
        </div>
      ) : null}
    </div>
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
  const row = "flex w-full items-center gap-2.5 border-2 px-1.5 py-1 text-left text-sm transition-colors";
  return (
    <aside className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] flex-col gap-1 overflow-y-auto bg-sunken p-3 lg:flex" aria-label="Déposer vers un vêtement">
      <p className="m-0 px-1 pb-2 text-sm text-subtle">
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
            className={cn(row, dropTarget === g.key ? "border-pin bg-pin-soft" : selectedCount ? "border-line hover:border-pin" : "border-transparent hover:bg-placeholder")}
          >
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element -- image locale (objet Blob)
              <img src={url} alt="" className="h-12 w-10 shrink-0 object-cover" draggable={false} />
            ) : (
              <span className="size-9 shrink-0 bg-placeholder" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-bold">
                {i + 1}
                {flagged.has(g.key) ? <span className="ml-1 text-warn-ink">●</span> : null}
              </span>
              <span className="block truncate text-subtle">{describeGarment(g.info)?.split(" · ")[0] ?? plural(g.photoIds.length, "photo(s)")}</span>
            </span>
            <span className="text-subtle tabular-nums">{g.photoIds.length}</span>
          </button>
        );
      })}
      <button type="button" {...dropProps(newKey)} onClick={() => onPick(newKey)} className={cn(row, "mt-1", dropTarget === newKey ? "border-pin bg-pin-soft" : "border-line-strong")}>
        <Trait name="plus" size={18} /> Nouveau vêtement
      </button>
      <button type="button" {...dropProps(trashKey)} onClick={() => onPick(trashKey)} className={cn(row, dropTarget === trashKey ? "border-pin bg-pin-soft" : "border-line-strong")}>
        <Trait name="corbeille" size={18} /> Corbeille
      </button>
    </aside>
  );
}
