"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { suggestionsFor, type ProposalField, type Suggestion } from "@/lib/domain/completion";
import type { CompletionRow } from "@/lib/data/completion";
import type { ItemProposal } from "../ai-actions";
import { applyCompletion } from "./actions";

type Phase =
  | { kind: "attente" }
  | { kind: "lecture" }
  | { kind: "erreur"; message: string }
  | { kind: "proposition"; suggestions: (Suggestion & { value: string })[] }
  | { kind: "enregistrement"; suggestions: (Suggestion & { value: string })[] }
  | { kind: "enregistre"; count: number }
  | { kind: "refuse" };

const LABELS: Record<ProposalField, string> = {
  titre: "Titre",
  catégorie: "Catégorie",
  marque: "Marque",
  couleur: "Couleur",
  matière: "Matière",
  taille: "Taille (lue sur l’étiquette)",
  présentation: "Phrase de présentation",
  état: "État",
};

/** Lecture par l'IA via une route : ne bloque pas les « Enregistrer » cliqués pendant ce temps. */
async function readPhotos(itemId: string): Promise<{ proposal?: ItemProposal; error?: string }> {
  try {
    const res = await fetch("/api/vision/proposer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId }) });
    return (await res.json()) as { proposal?: ItemProposal; error?: string };
  } catch {
    return { error: "Le service ne répond pas, réessaie." };
  }
}

/**
 * Articles déjà relus par l'IA sur cet ordinateur (et leur nombre de photos) :
 * on ne les recoche pas d'office, pour ne pas payer deux fois la même lecture.
 */
const SEEN_KEY = "pli-ia-relus";
function loadSeen(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}
function markSeen(id: string, photoCount: number) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ ...loadSeen(), [id]: photoCount }));
  } catch {
    /* navigation privée : tant pis */
  }
}

const field = "w-full rounded-md border border-line-strong bg-surface px-2.5 py-2 text-sm outline-none focus:border-pin";

/** L'IA peut relire cet article : des photos, et au moins une case qu'elle sait remplir. */
const canAsk = (r: CompletionRow) => r.item.photoCount > 0 && r.gaps.ai.length > 0;

export function CompletionBoard({ rows }: { rows: CompletionRow[] }) {
  const [view, setView] = useState<"ia" | "tout">("ia");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(rows.filter(canAsk).map((r) => r.id)));
  const [phases, setPhases] = useState<Record<string, Phase>>({});
  const [progress, setProgress] = useState<{ done: number; total: number; current: string | null } | null>(null);
  const stopRef = useRef(false);
  const [seen, setSeen] = useState<Record<string, number>>({});
  // Après le premier affichage (le navigateur seul connaît cette liste) : un article déjà relu, sans nouvelle photo, n'est plus coché d'office.
  useEffect(() => {
    const s = loadSeen();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage n'existe qu'après l'affichage
    setSeen(s);
    setPicked((p) => new Set([...p].filter((id) => s[id] !== rows.find((r) => r.id === id)?.item.photoCount)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois, au chargement
  }, []);

  const incomplete = rows.filter((r) => r.gaps.ai.length + r.gaps.own.length > 0 || phases[r.id]);
  const forAi = incomplete.filter((r) => canAsk(r) || phases[r.id]);
  const shown = view === "ia" ? forAi : incomplete;
  const complete = rows.length - rows.filter((r) => r.gaps.ai.length + r.gaps.own.length > 0).length;
  const askable = useMemo(() => shown.filter(canAsk), [shown]);
  const pickedAskable = askable.filter((r) => picked.has(r.id));
  const allPicked = askable.length > 0 && askable.every((r) => picked.has(r.id));
  const running = progress != null && progress.current != null;

  const setPhase = (id: string, p: Phase | null) =>
    setPhases((all) => {
      const n = { ...all };
      if (p) n[id] = p;
      else delete n[id];
      return n;
    });

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  /** Un article après l'autre : on voit où on en est, et on peut s'arrêter. */
  const run = async (targets: CompletionRow[]) => {
    stopRef.current = false;
    setPhases((all) => ({ ...all, ...Object.fromEntries(targets.map((r) => [r.id, { kind: "attente" } as Phase])) }));
    for (let i = 0; i < targets.length; i++) {
      const r = targets[i];
      if (stopRef.current) {
        targets.slice(i).forEach((t) => setPhase(t.id, null));
        break;
      }
      setProgress({ done: i, total: targets.length, current: r.code });
      setPhase(r.id, { kind: "lecture" });
      const res = await readPhotos(r.id);
      if (!res.proposal) {
        setPhase(r.id, { kind: "erreur", message: res.error ?? "L’analyse n’a pas abouti." });
        continue;
      }
      markSeen(r.id, r.item.photoCount);
      setSeen((s) => ({ ...s, [r.id]: r.item.photoCount }));
      const suggestions = suggestionsFor(r.item, res.proposal).map((s) => ({ ...s, value: s.proposed }));
      setPhase(r.id, { kind: "proposition", suggestions });
    }
    setProgress((p) => (p ? { done: p.total, total: p.total, current: null } : null));
    setPicked(new Set());
  };

  const save = async (r: CompletionRow, suggestions: (Suggestion & { value: string })[]) => {
    const kept = suggestions.filter((s) => s.checked && s.value.trim());
    if (!kept.length) return setPhase(r.id, { kind: "refuse" });
    setPhase(r.id, { kind: "enregistrement", suggestions });
    const values = Object.fromEntries(kept.map((s) => [s.field, s.field === "catégorie" ? s.proposed : s.value]));
    const res = await applyCompletion(r.id, values);
    if (res.error) setPhase(r.id, { kind: "erreur", message: res.error });
    else setPhase(r.id, { kind: "enregistre", count: res.saved ?? kept.length });
  };

  /** Un article validé ou refusé : on descend au suivant qui attend d'être vérifié. */
  const goNext = (fromId: string) => {
    const order = shown.map((r) => r.id);
    const next = order.slice(order.indexOf(fromId) + 1).find((id) => phases[id]?.kind === "proposition");
    if (next) requestAnimationFrame(() => document.getElementById(`a-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const pending = shown.filter((r) => phases[r.id]?.kind === "proposition");
  const [savingAll, setSavingAll] = useState(false);
  /** Enregistre d'un coup, pour chaque article relu, les cases restées cochées (rien d'autre). */
  const saveAll = async () => {
    setSavingAll(true);
    for (const r of pending) {
      const p = phases[r.id];
      if (p?.kind === "proposition") await save(r, p.suggestions);
    }
    setSavingAll(false);
  };

  const edit = (id: string, i: number, patch: Partial<Suggestion & { value: string }>) =>
    setPhases((all) => {
      const p = all[id];
      if (p?.kind !== "proposition") return all;
      return { ...all, [id]: { ...p, suggestions: p.suggestions.map((s, j) => (j === i ? { ...s, ...patch } : s)) } };
    });

  return (
    <div className="flex flex-col gap-4">
      <section className="sticky top-0 z-10 flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 shadow-sm">
        <p className="m-0 text-sm text-muted">
          <strong className="text-ink">{incomplete.length}</strong> article{incomplete.length > 1 ? "s" : ""} sur {rows.length} ont des cases vides ·{" "}
          <strong className="text-ink">{rows.filter(canAsk).length}</strong> peuvent être complétés par l’IA · {complete} complet{complete > 1 ? "s" : ""}, rien à faire.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {askable.length ? (
            <Button disabled={running} onClick={() => setPicked(allPicked ? new Set() : new Set(askable.map((r) => r.id)))}>
              {allPicked ? "Tout désélectionner" : `Tout sélectionner (${askable.length})`}
            </Button>
          ) : null}
          <Button variant="primary" disabled={running || !pickedAskable.length} onClick={() => void run(pickedAskable)}>
            {running ? "L’IA lit les photos…" : `✨ Remplir avec l’IA (${pickedAskable.length} article${pickedAskable.length > 1 ? "s" : ""})`}
          </Button>
          {running ? (
            <Button variant="ghost" onClick={() => (stopRef.current = true)}>
              Arrêter après celui-ci
            </Button>
          ) : null}
          {!running && pending.length ? (
            <Button variant="primary" disabled={savingAll} onClick={() => void saveAll()}>
              {savingAll ? "Enregistrement…" : `✓ Tout enregistrer (${pending.length} article${pending.length > 1 ? "s" : ""})`}
            </Button>
          ) : null}
          <span className="text-xs text-subtle">
            {pending.length && !running
              ? "« Tout enregistrer » garde seulement les cases cochées de chaque article. Décoche d’abord ce que tu ne veux pas."
              : "Un article à la fois. Rien n’est enregistré avant que tu valides. Un article déjà complet n’est jamais relu."}
          </span>
        </div>
        {progress ? (
          <div className="flex flex-col gap-1">
            <div className="h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
              <div className="h-full rounded-full bg-pin transition-[width] duration-300" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
            <span className="text-xs text-subtle">
              {progress.current
                ? `Article ${progress.done + 1} sur ${progress.total} : ${progress.current}`
                : `Terminé : ${progress.total} article${progress.total > 1 ? "s" : ""} relu${progress.total > 1 ? "s" : ""}. Vérifie les propositions ci-dessous.`}
            </span>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["ia", `L’IA peut aider (${forAi.length})`],
            ["tout", `Tous les incomplets (${incomplete.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={cn(
              "rounded-md border px-3 py-1.5 text-[13px] font-[550] transition-colors",
              view === id ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-muted hover:bg-sunken",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="m-0 rounded-lg border border-dashed border-line-strong bg-surface px-4 py-8 text-center text-sm text-subtle">
          {view === "ia" ? "L’IA n’a rien à compléter : il ne reste que tes cases à toi (onglet « Tous les incomplets »)." : "Tous tes articles sont complets."}
        </p>
      ) : (
        <div className="rounded-lg border border-line bg-surface">
          {askable.length ? (
            <label className="flex items-center gap-3 border-b border-line px-3 py-2.5 text-sm font-[550]">
              <input
                type="checkbox"
                className="size-4"
                checked={allPicked}
                disabled={running}
                onChange={() => setPicked(allPicked ? new Set() : new Set(askable.map((r) => r.id)))}
              />
              Tout cocher ({askable.length}) <span className="font-normal text-subtle">· {pickedAskable.length} coché{pickedAskable.length > 1 ? "s" : ""}</span>
            </label>
          ) : null}
          <ul className="m-0 list-none p-0">
            {shown.map((r) => (
              <Row
                key={r.id}
                row={r}
                phase={phases[r.id]}
                picked={picked.has(r.id)}
                disabled={running}
                onToggle={() => toggle(r.id)}
                onRetry={() => void run([r])}
                onEdit={(i, patch) => edit(r.id, i, patch)}
                seen={seen[r.id] === r.item.photoCount}
                onSave={(s) => {
                  goNext(r.id);
                  void save(r, s);
                }}
                onRefuse={() => {
                  goNext(r.id);
                  setPhase(r.id, { kind: "refuse" });
                }}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Row({
  row: r,
  phase,
  picked,
  disabled,
  onToggle,
  onRetry,
  onEdit,
  onSave,
  onRefuse,
  seen,
}: {
  seen: boolean;
  row: CompletionRow;
  phase: Phase | undefined;
  picked: boolean;
  disabled: boolean;
  onToggle: () => void;
  onRetry: () => void;
  onEdit: (i: number, patch: Partial<Suggestion & { value: string }>) => void;
  onSave: (s: (Suggestion & { value: string })[]) => void;
  onRefuse: () => void;
}) {
  const ask = canAsk(r);
  const why = r.gaps.ai.length === 0 ? "rien pour l’IA" : r.item.photoCount === 0 ? "pas de photo" : null;
  return (
    <li id={`a-${r.id}`} className={cn("scroll-mt-56 flex flex-col gap-2 border-b border-line px-3 py-3 last:border-0", picked && !phase && "bg-pin-soft/50")}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={ask && picked}
          disabled={!ask || disabled}
          onChange={onToggle}
          title={why ?? undefined}
          aria-label={`Faire relire ${r.code} par l’IA`}
          className="mt-3 size-4 shrink-0"
        />
        {r.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
          <img src={r.thumbUrl} alt="" className="size-14 shrink-0 rounded object-cover" />
        ) : (
          <span className="size-14 shrink-0 rounded bg-sunken" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <Link href={`/articles/${r.code}/modifier`} className="font-mono text-sm font-[650] text-ink">
              {r.code}
            </Link>
            <span className="truncate text-sm">{r.title ?? "Sans titre"}</span>
          </span>
          {r.category ? <span className="truncate text-xs text-subtle">{r.category}</span> : null}
          <span className="flex flex-wrap gap-1.5 text-xs">
            {r.gaps.ai.length ? (
              <span className="rounded bg-pin-soft px-1.5 py-0.5 text-pin-ink">L’IA peut remplir : {r.gaps.ai.join(", ")}</span>
            ) : null}
            {r.gaps.own.length ? (
              <span className="rounded bg-warn-soft px-1.5 py-0.5 text-warn-ink">À toi : {r.gaps.own.join(", ")}</span>
            ) : null}
            {seen && ask && !phase ? <span className="rounded bg-sunken px-1.5 py-0.5 text-subtle">Déjà relu par l’IA : rien trouvé de plus, pas recoché</span> : null}
            {why === "pas de photo" ? <span className="rounded bg-sunken px-1.5 py-0.5 text-subtle">Pas de photo : l’IA ne peut rien lire</span> : null}
          </span>
        </div>
        <PhaseLabel phase={phase} onRetry={onRetry} disabled={disabled} />
      </div>

      {phase?.kind === "proposition" || phase?.kind === "enregistrement" ? (
        <div className="ml-7 flex flex-col gap-2 rounded-md border border-pin/30 bg-pin-soft/40 p-3">
          {phase.suggestions.length === 0 ? (
            <p className="m-0 text-sm text-muted">L’IA n’a rien lu de plus sur les photos (étiquettes absentes ou illisibles ?). Complète la fiche à la main.</p>
          ) : (
            <>
              <span className="text-xs font-[550] text-muted">Ce que l’IA propose. Coche ce que tu gardes, corrige si besoin :</span>
              {phase.suggestions.map((s, i) => (
                <div key={s.field} className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={s.checked}
                    onChange={(e) => onEdit(i, { checked: e.target.checked })}
                    aria-label={`Garder ${LABELS[s.field]}`}
                    className="mt-2.5 size-4 shrink-0"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-xs font-[550]">
                      {LABELS[s.field]}
                      {s.current ? (
                        <span className="font-normal text-warn-ink">
                          {s.checked ? ` · remplacera « ${s.current} »` : ` · tu avais mis « ${s.current} » : gardé, sauf si tu coches`}
                        </span>
                      ) : null}
                      {s.note ? <span className="font-normal text-warn-ink"> · {s.note}</span> : null}
                    </span>
                    {s.field === "catégorie" || s.field === "état" ? (
                      <span className="text-sm">{s.display}</span>
                    ) : s.field === "présentation" ? (
                      <textarea rows={2} value={s.value} onChange={(e) => onEdit(i, { value: e.target.value, checked: true })} className={field} />
                    ) : (
                      <input value={s.value} onChange={(e) => onEdit(i, { value: e.target.value, checked: true })} className={cn(field, "h-9 py-0")} />
                    )}
                  </div>
                </div>
              ))}
            </>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {phase.suggestions.some((s) => s.checked) ? (
              <Button variant="primary" disabled={phase.kind === "enregistrement"} onClick={() => onSave(phase.suggestions)}>
                {phase.kind === "enregistrement" ? "Enregistrement…" : `Enregistrer (${phase.suggestions.filter((s) => s.checked).length})`}
              </Button>
            ) : null}
            <Button variant="ghost" disabled={phase.kind === "enregistrement"} onClick={onRefuse}>
              {phase.suggestions.length ? "Refuser tout" : "OK"}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function PhaseLabel({ phase, onRetry, disabled }: { phase: Phase | undefined; onRetry: () => void; disabled: boolean }) {
  if (!phase) return null;
  const text: Record<Phase["kind"], string> = {
    attente: "En attente",
    lecture: "L’IA lit les photos…",
    erreur: "",
    proposition: "À vérifier",
    enregistrement: "Enregistrement…",
    enregistre: "",
    refuse: "Refusé, rien changé",
  };
  if (phase.kind === "erreur")
    return (
      <span className="flex shrink-0 flex-col items-end gap-1 text-right text-xs text-warn-ink">
        {phase.message}
        <Button variant="ghost" className="h-8" disabled={disabled} onClick={onRetry}>
          Réessayer
        </Button>
      </span>
    );
  return (
    <span className={cn("shrink-0 text-right text-xs", phase.kind === "enregistre" ? "font-[550] text-pin-ink" : "text-subtle")}>
      {phase.kind === "enregistre" ? `✓ ${phase.count} case${phase.count > 1 ? "s" : ""} enregistrée${phase.count > 1 ? "s" : ""}` : text[phase.kind]}
    </span>
  );
}
