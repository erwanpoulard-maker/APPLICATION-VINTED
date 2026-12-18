"use client";

import { plural } from "@/lib/text/plural";
import { useEffect, useState } from "react";
import { askExtension } from "@/lib/extension/bridge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { splitLabelsByShop } from "@/lib/labels/shop-split";
import { storeLabel } from "@/lib/labels/store";

interface ShipItem {
  id: string;
  code: string;
  title: string | null;
  size: string | null;
  bin: string | null;
}

interface Dropped {
  name: string;
  bytes: ArrayBuffer;
  itemId: string;
  /** Gardé par l'extension sur Vinted, article pas retrouvé tout seul. */
  fromVinted?: string;
}

/**
 * Bordereaux groupés : tout se passe dans le navigateur. On associe chaque
 * bordereau à un article vendu (dans l'ordre des ventes par défaut, modifiable).
 */
export function LabelMerger({ items }: { items: ShipItem[] }) {
  const [files, setFiles] = useState<Dropped[]>([]);
  const [thermal, setThermal] = useState(false);
  const [sheet, setSheet] = useState(true);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string[]>([]);
  const [over, setOver] = useState(false);

  // Bordereaux reçus de Vinted dont l'article n'a pas été retrouvé : à relier ici.
  useEffect(() => {
    void askExtension<{ type: string; labels?: { id: string; title: string; pdf: string; vintedMemberId?: string }[] }>({ type: "labels-get" }, ["labels"], 1500).then(async (got) => {
      const all = got?.labels ?? [];
      if (!all.length) return;
      // Plusieurs boutiques : on ne montre que les bordereaux du compte Vinted de la boutique ouverte.
      const res = await createClient()?.rpc("my_shops");
      const shops = res && !res.error ? (res.data ?? []).map((s) => ({ id: s.id, name: s.name, vintedMemberId: s.vinted_member_id, active: s.active })) : [];
      const list = splitLabelsByShop(all, shops).here;
      if (!list.length) return;
      setFiles((cur) => [
        ...list
          .filter((l) => !cur.some((f) => f.fromVinted === l.id))
          .map((l) => ({ name: `Vinted : ${l.title || "vente"}`, bytes: Uint8Array.from(atob(l.pdf), (c) => c.charCodeAt(0)).buffer, itemId: "", fromVinted: l.id })),
        ...cur,
      ]);
    });
  }, []);

  const add = async (list: FileList | null) => {
    if (!list) return;
    const pdfs = [...list].filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")).sort((a, b) => a.lastModified - b.lastModified);
    const next = [...files];
    for (const f of pdfs) {
      const used = new Set(next.map((x) => x.itemId));
      next.push({ name: f.name, bytes: await f.arrayBuffer(), itemId: items.find((i) => !used.has(i.id))?.id ?? "" });
    }
    setFiles(next);
    setReport([]);
  };

  /** Chaque bordereau relié à un article est gardé dans Vendia, sur sa fiche. */
  const keep = async (): Promise<string[]> => {
    const supabase = createClient();
    const linked = files.filter((f) => f.itemId);
    if (!supabase || !linked.length) return [];
    let ok = 0;
    let off = false;
    for (const f of linked) {
      const r = await storeLabel(supabase, f.itemId, f.bytes);
      if (r === "ok") ok++;
      else if (r === "pas-active") off = true;
    }
    const fromVinted = linked.filter((f) => f.fromVinted).map((f) => f.fromVinted!);
    if (!off && fromVinted.length) await askExtension({ type: "labels-done", ids: fromVinted }, ["labels-done"], 1500);
    if (off) return ["Les bordereaux ne sont pas encore gardés dans Vendia : il manque une mise à jour de la base (fichier ajout-bordereaux.sql)."];
    const lost = linked.length - ok;
    return [`${ok} ${ok > 1 ? "bordereaux rangés" : "bordereau rangé"} avec ${ok > 1 ? "leurs articles" : "son article"} : retrouvez-les sur la fiche.`, ...(lost ? [`${lost} ${lost > 1 ? "bordereaux pas enregistrés" : "bordereau pas enregistré"} : réessayez.`] : [])];
  };

  const build = async () => {
    setBusy(true);
    try {
      const { mergeLabels } = await import("@/lib/labels/merge");
      const dateLabel = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
      const r = await mergeLabels(
        files.map((f) => ({ name: f.name, bytes: f.bytes, item: items.find((i) => i.id === f.itemId) ?? null })),
        { thermal, packingSheet: sheet, dateLabel },
      );
      const url = URL.createObjectURL(new Blob([r.pdf.slice().buffer], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `bordereaux-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      const kept = await keep();
      setReport([`PDF créé : ${plural(r.pages, "page(s)")}.`, ...kept, ...r.errors]);
    } catch {
      setReport(["Le PDF n’a pas pu être créé. Réessayez, ou imprimez les bordereaux un par un."]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void add(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-6 py-8 text-center text-sm ${over ? "border-pin bg-pin-soft" : "border-line-strong bg-sunken"}`}
      >
        <span className="font-[550]">Glissez ici les bordereaux PDF téléchargés depuis Vinted</span>
        <span className="text-xs text-subtle">ou cliquez pour les choisir · chacun est gardé sur la fiche de son article</span>
        <input type="file" accept="application/pdf,.pdf" multiple className="sr-only" onChange={(e) => void add(e.target.files)} />
      </label>

      {files.length ? (
        <ol className="m-0 flex flex-col gap-1.5 p-0 pl-5 text-sm">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <span className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <select
                  value={f.itemId}
                  onChange={(e) => setFiles(files.map((x, k) => (k === i ? { ...x, itemId: e.target.value } : x)))}
                  aria-label={`Article du bordereau ${f.name}`}
                  className="h-8 max-w-[320px] rounded-md border border-line-strong bg-surface px-2 text-sm"
                >
                  <option value="">Article ?</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.code} · {it.title ?? ""}
                      {it.bin ? ` · bac ${it.bin}` : ""}
                    </option>
                  ))}
                </select>
                <button type="button" className="text-xs text-subtle" onClick={() => setFiles(files.filter((_, k) => k !== i))} aria-label={`Retirer ${f.name}`}>
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={sheet} onChange={(e) => setSheet(e.target.checked)} />
          fiche de préparation en première page
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={thermal} onChange={(e) => setThermal(e.target.checked)} />
          format 10 × 15 cm (imprimante thermique)
        </label>
        <Button
          type="button"
          className="ml-auto"
          disabled={!files.some((f) => f.itemId) || busy}
          onClick={() => {
            setBusy(true);
            void keep()
              .then(setReport)
              .finally(() => setBusy(false));
          }}
        >
          Ranger sans imprimer
        </Button>
        <Button type="button" variant="primary" disabled={!files.length || busy} onClick={() => void build()}>
          {busy ? "Création…" : `Créer un seul PDF (${files.length})`}
        </Button>
      </div>
      {thermal ? (
        <p className="m-0 text-xs text-subtle">En 10 × 15, chaque page du bordereau est réduite pour tenir sur l’étiquette. Imprimez-en un pour vérifier que le code-barres se lit bien.</p>
      ) : null}
      {items.length === 0 ? <p className="m-0 text-xs text-subtle">Aucun article dans « Vendu à expédier » : la fiche de préparation n’aura pas les bacs.</p> : null}
      {report.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 rounded-md border border-line bg-sunken p-3 text-sm">
          {report.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
