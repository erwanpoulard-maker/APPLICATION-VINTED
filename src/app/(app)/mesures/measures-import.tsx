"use client";

import { plural } from "@/lib/text/plural";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { MEASURE_LABELS, type MeasureKey } from "@/lib/catalog/vinted";
import { cleNumero } from "@/lib/domain/numero";
import { parseMeasureSheet, trouverArticle, type ParsedSheet } from "@/lib/measures/sheet";
import type { Row } from "write-excel-file/browser";
import { saveMeasures } from "./actions";
import type { MeasureRow } from "./measures-sheet";

type Status = "pret" | "enregistre" | { size: string } | { error: string };

/**
 * Import des mesures depuis Excel : le fichier modèle liste les articles sans
 * mesures ; on le remplit, on le dépose ici, on vérifie l'aperçu, on enregistre.
 */
export function MeasuresImport({ items }: { items: MeasureRow[] }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<(ParsedSheet & { fileName: string }) | null>(null);
  const [status, setStatus] = useState<Record<number, Status>>({});
  const [busy, setBusy] = useState(false);
  const lignes = (parsed?.entries ?? []).map((e) => {
    const r = trouverArticle(e.article, items);
    return { ...e, ...("article" in r ? { item: r.article, erreur: null } : { item: null, erreur: r.erreur }) };
  });

  const downloadTemplate = async () => {
    const writeExcelFile = (await import("write-excel-file/browser")).default;
    const todo = items.filter((i) => i.fields.length > 0 && Object.keys(i.values).length === 0);
    const list = todo.length ? todo : items.filter((i) => i.fields.length > 0);
    // Colonnes : toutes les mesures utiles à ces articles, dans l'ordre du catalogue.
    const keys = (Object.keys(MEASURE_LABELS) as MeasureKey[]).filter((k) => list.some((i) => i.fields.some((f) => f.key === k)));
    const header: Row = ["Article", "Titre (pour vous repérer)", ...keys.map((k) => MEASURE_LABELS[k])].map((value) => ({
      value,
      fontWeight: "bold" as const,
      backgroundColor: "#E4E8FF",
    }));
    const rows: Row[] = list.map((i): Row => [
      // En texte : le numéro 1.10 doit rester 1.10. Sans numéro (ou porté deux fois), la référence de Vendia.
      { value: i.numero && list.filter((x) => x.numero && cleNumero(x.numero) === cleNumero(i.numero!)).length === 1 ? i.numero : i.code, type: String },
      { value: i.title ?? "" },
      ...keys.map((k) => (i.fields.some((f) => f.key === k) ? null : { value: "—", backgroundColor: "#EEEEEE", color: "#999999" })),
    ]);
    await writeExcelFile([header, ...rows], { columns: [{ width: 10 }, { width: 38 }, ...keys.map(() => ({ width: 18 }))] }).toFile(
      `mesures-a-remplir-${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
  };

  const onFile = async (file: File) => {
    setStatus({});
    try {
      let rows: unknown[][];
      if (/\.csv$/i.test(file.name)) {
        const text = await file.text();
        const sep = text.split("\n")[0].includes(";") ? ";" : ",";
        rows = text.split(/\r?\n/).map((line) => line.split(sep).map((c) => c.replace(/^"|"$/g, "")));
      } else {
        const { readSheet } = await import("read-excel-file/browser");
        rows = (await readSheet(file)) as unknown[][];
      }
      setParsed({ ...parseMeasureSheet(rows), fileName: file.name });
    } catch {
      setParsed({ columns: [], ignoredHeaders: [], entries: [], fileName: file.name, error: "Fichier illisible : enregistrez-le en .xlsx (ou .csv) et réessayez." });
    }
  };

  const ready = lignes.filter((e) => e.item && e.problems.length === 0 && Object.keys(e.values).length > 0);

  const saveAll = async () => {
    setBusy(true);
    for (const e of ready) {
      const item = e.item!;
      const values = Object.fromEntries(Object.entries(e.values).map(([k, v]) => [k, String(v)]));
      const r = await saveMeasures(item.id, values);
      setStatus((s) => ({ ...s, [e.row]: r.error ? { error: r.error } : r.size ? { size: r.size } : "enregistre" }));
    }
    setBusy(false);
  };

  return (
    <Card>
      <CardTitle aside="le plus rapide pour un gros lot">Avec un fichier Excel</CardTitle>
      <ol className="m-0 mb-3 flex flex-col gap-1.5 pl-6">
        <li>Téléchargez le fichier à remplir : il liste vos articles sans mesures, avec leur numéro.</li>
        <li>Remplissez les mesures en cm (case grise = pas utile pour cet article). Gardez la colonne « Article ».</li>
        <li>Déposez le fichier ici, vérifiez l’aperçu, enregistrez.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void downloadTemplate()}>Télécharger le fichier à remplir</Button>
        <Button variant="primary" onClick={() => inputRef.current?.click()}>
          Importer le fichier rempli
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.csv"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {parsed ? (
        <div className="mt-4 flex flex-col gap-2">
          <p className="m-0 text-sm">
            <strong>{parsed.fileName}</strong>
            {parsed.error ? <span className="text-warn-ink"> · {parsed.error}</span> : ` · ${plural(parsed.entries.length, "ligne(s)")} · colonnes reconnues : ${parsed.columns.map((c) => c.header).join(", ")}`}
          </p>
          {parsed.ignoredHeaders.length ? <p className="m-0 text-xs text-subtle">Colonnes ignorées : {parsed.ignoredHeaders.join(", ")}</p> : null}
          {parsed.entries.length ? (
            <div className="max-h-[420px] overflow-auto border-t-2 border-ink">
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {lignes.map((e) => {
                    const item = e.item;
                    const st = status[e.row];
                    const unused = item ? Object.keys(e.values).filter((k) => !item.fields.some((f) => f.key === k)) : [];
                    return (
                      <tr key={e.row} className="border-b border-line last:border-0">
                        <td className="px-3 py-1.5 font-bold">{String(e.article)}</td>
                        <td className="px-3 py-1.5">{item?.title ?? <span className="text-warn-ink">{e.erreur}</span>}</td>
                        <td className="px-3 py-1.5 text-xs text-muted">
                          {Object.entries(e.values)
                            .map(([k, v]) => `${MEASURE_LABELS[k as MeasureKey]} ${String(v).replace(".", ",")} cm`)
                            .join(" · ") || "aucune mesure"}
                          {unused.length ? <span className="text-warn-ink"> · pas utile pour cette catégorie : {unused.map((k) => MEASURE_LABELS[k as MeasureKey]).join(", ")}</span> : null}
                          {e.problems.length ? <span className="text-warn-ink"> · {e.problems.join(" · ")}</span> : null}
                        </td>
                        <td className={cn("px-3 py-1.5 text-right text-xs", st === "enregistre" || (typeof st === "object" && "size" in st) ? "text-pin-ink" : "text-warn-ink")}>
                          {st === "enregistre" ? "Enregistré" : typeof st === "object" ? ("size" in st ? `Enregistré, taille ${st.size}` : st.error) : ""}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
          {ready.length ? (
            <Button variant="primary" className="self-start" disabled={busy} onClick={() => void saveAll()}>
              {busy ? "Enregistrement…" : `Enregistrer les mesures de ${plural(ready.length, "article(s)")}`}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
