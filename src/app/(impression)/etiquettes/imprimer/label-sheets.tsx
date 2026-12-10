"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { A4, getLabelFormat, LABEL_FORMATS, labelBox, layoutSheets, perSheet, type LabelFormat } from "@/lib/labels/formats";

export interface PrintLabel {
  code: string;
  brand: string | null;
  size: string | null;
  title: string | null;
  qr: { size: number; d: string };
}

const FORMAT_KEY = "pli.etiquettes.format";

/** Aperçu à taille réelle + impression. Seules les planches sortent sur papier. */
export function LabelSheets({ labels }: { labels: PrintLabel[] }) {
  const router = useRouter();
  // Le format choisi la dernière fois est retenu sur cet ordinateur.
  const saved = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(FORMAT_KEY),
    () => null,
  );
  const [picked, setFormatId] = useState<string | null>(null);
  const formatId = picked ?? saved ?? LABEL_FORMATS[0].id;
  const [start, setStart] = useState(1);
  const format = getLabelFormat(formatId);
  const sheets = layoutSheets(format, labels, start - 1);

  return (
    <div className="min-h-dvh bg-sunken print:bg-white">
      <style>{`@page { size: A4; margin: 0; } @media print { html, body { background: #fff !important; } }`}</style>

      <div className="sticky top-0 z-10 flex flex-wrap items-end gap-4 border-b border-line bg-surface px-6 py-4 print:hidden">
        <div className="flex flex-col gap-0.5">
          <button type="button" onClick={() => router.back()} className="self-start text-[13px] text-subtle hover:text-ink">
            ← Retour
          </button>
          <h1 className="m-0 text-xl font-[650] tracking-[-0.02em]">
            {labels.length} étiquette{labels.length > 1 ? "s" : ""} · {sheets.length} planche{sheets.length > 1 ? "s" : ""}
          </h1>
        </div>
        <label className="flex flex-col gap-1 text-xs font-[550] text-muted">
          Format de vos planches
          <select
            value={format.id}
            onChange={(e) => {
              setFormatId(e.target.value);
              localStorage.setItem(FORMAT_KEY, e.target.value);
              setStart((s) => Math.min(s, perSheet(getLabelFormat(e.target.value))));
            }}
            className="h-[38px] rounded-md border border-line-strong bg-surface px-2 text-sm text-ink"
          >
            {LABEL_FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-[550] text-muted">
          Commencer à la case n°
          <input
            type="number"
            min={1}
            max={perSheet(format)}
            value={start}
            onChange={(e) => setStart(Math.min(perSheet(format), Math.max(1, Number(e.target.value) || 1)))}
            className="h-[38px] w-[90px] rounded-md border border-line-strong bg-surface px-3 text-sm tabular-nums text-ink"
          />
        </label>
        <Button variant="primary" onClick={() => window.print()} className="ml-auto">
          Imprimer
        </Button>
        <p className="m-0 w-full text-xs text-subtle">
          {format.hint}. Dans la fenêtre d’impression, choisissez <strong>Marges : aucune</strong> et <strong>Échelle : 100 %</strong> (ou « Taille réelle »). Faites un premier essai sur une feuille blanche posée contre une planche pour vérifier.
          {start > 1 ? ` Les ${start - 1} premières cases restent vides (planche entamée).` : ""}
        </p>
      </div>

      <div className="flex flex-col items-center gap-6 py-6 print:block print:p-0">
        {sheets.map((slots, i) => (
          <section
            key={i}
            aria-label={`Planche ${i + 1}`}
            className="relative shrink-0 overflow-hidden bg-white shadow-[0_1px_3px_rgb(0_0_0/0.12)] print:shadow-none"
            style={{ width: `${A4.width}mm`, height: `${A4.height}mm`, breakAfter: i < sheets.length - 1 ? "page" : "auto" }}
          >
            {/* Cases de la planche, visibles à l'écran seulement. */}
            {Array.from({ length: perSheet(format) }, (_, idx) => {
              const b = labelBox(format, idx);
              return (
                <div
                  key={`c${idx}`}
                  className="absolute rounded-[2mm] border border-dashed border-line-strong print:hidden"
                  style={{ left: `${b.x}mm`, top: `${b.y}mm`, width: `${b.w}mm`, height: `${b.h}mm` }}
                />
              );
            })}
            {slots.map(({ index, label }) => (
              <Label key={label.code} label={label} format={format} index={index} />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

function Label({ label, format, index }: { label: PrintLabel; format: LabelFormat; index: number }) {
  const b = labelBox(format, index);
  // Marges intérieures : les imprimantes n'impriment pas tout au bord de la feuille.
  const padX = 4;
  const padY = 4;
  const qrSize = Math.min(b.h - 2 * padY, b.w * 0.36);
  const wide = b.w > 90;
  const details = [label.size ? `T. ${label.size}` : null, label.brand].filter(Boolean).join(" · ");
  return (
    <div
      className="absolute flex items-center text-black"
      style={{ left: `${b.x}mm`, top: `${b.y}mm`, width: `${b.w}mm`, height: `${b.h}mm`, padding: `${padY}mm ${padX}mm`, gap: "3mm" }}
    >
      <svg viewBox={`0 0 ${label.qr.size} ${label.qr.size}`} style={{ width: `${qrSize}mm`, height: `${qrSize}mm`, flexShrink: 0 }} shapeRendering="crispEdges" aria-hidden="true">
        <path d={label.qr.d} fill="#000" />
      </svg>
      <div className="flex min-w-0 flex-1 flex-col" style={{ gap: "1mm" }}>
        <span className="font-mono leading-none font-bold tracking-[-0.02em]" style={{ fontSize: wide ? "22pt" : "17pt" }}>
          {label.code}
        </span>
        {details ? (
          <span className="truncate leading-tight font-semibold" style={{ fontSize: wide ? "11pt" : "9pt" }}>
            {details}
          </span>
        ) : null}
        {label.title ? (
          <span className="line-clamp-2 leading-tight" style={{ fontSize: wide ? "9pt" : "7.5pt" }}>
            {label.title}
          </span>
        ) : null}
      </div>
    </div>
  );
}
