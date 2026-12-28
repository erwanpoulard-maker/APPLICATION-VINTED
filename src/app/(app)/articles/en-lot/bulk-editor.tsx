"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatCents, parseEurosToCents } from "@/lib/money";
import { STOCK_VIEWS } from "@/lib/domain/stages";
import { CONDITION_LABELS, type ItemCondition, type ItemStatus } from "@/lib/domain/status";
import type { PriceOp } from "@/lib/domain/bulk-edit";
import { Vignette } from "@/components/revers/vignette";
import type { Vue } from "@/lib/revers/vues";
import { useSupprimer } from "../supprimer";
import { bulkEdit, type BulkInput } from "./actions";

export interface BulkItem {
  id: string;
  numero: string | null;
  title: string | null;
  status: ItemStatus;
  brand: string | null;
  category: string | null;
  size: string | null;
  priceCents: number | null;
  thumbUrl: string | null;
}

const STAGES = STOCK_VIEWS.filter((v) => v.id === "tout" || v.id === "creation" || v.id === "vente");

export function BulkEditor({ items, brands, vues = {} }: { items: BulkItem[]; brands: string[]; vues?: Record<string, Vue> }) {
  const [stage, setStage] = useState<string>("tout");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [priceOp, setPriceOp] = useState<PriceOp>("baisser");
  const [priceVal, setPriceVal] = useState("");
  const [condition, setCondition] = useState<"" | ItemCondition>("");
  const [brand, setBrand] = useState("");
  const [purchase, setPurchase] = useState("");
  const [purchaseMode, setPurchaseMode] = useState<"chacun" | "repartir">("chacun");
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const [pending, start] = useTransition();
  const { supprimer, enCours } = useSupprimer();

  const shown = useMemo(() => {
    const statuses = STAGES.find((s) => s.id === stage)?.statuses;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((i) => {
      if (statuses && !statuses.includes(i.status)) return false;
      const hay = [i.numero && `n° ${i.numero}`, i.title, i.brand, i.category, i.size].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [items, stage, q]);
  const allShownPicked = shown.length > 0 && shown.every((i) => picked.has(i.id));

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleAll = () =>
    setPicked((p) => {
      const n = new Set(p);
      shown.forEach((i) => (allShownPicked ? n.delete(i.id) : n.add(i.id)));
      return n;
    });

  // Ce qui va changer, en clair, avant de valider.
  const summary: string[] = [];
  const input: BulkInput = { ids: [...picked] };
  let invalid: string | null = null;
  if (priceVal.trim()) {
    const value = priceOp === "fixer" ? parseEurosToCents(priceVal) : Number(priceVal.replace(",", "."));
    if (value == null || !(value > 0)) invalid = "Prix ou pourcentage illisible.";
    else {
      input.price = { op: priceOp, value };
      summary.push(priceOp === "fixer" ? `prix à ${formatCents(value)}` : `prix ${priceOp === "baisser" ? "baissé" : "monté"} de ${value} % (arrondi à l’euro)`);
    }
  }
  if (condition) {
    input.condition = condition;
    summary.push(CONDITION_LABELS[condition].toLowerCase());
  }
  if (brand.trim()) {
    input.brand = brand;
    summary.push(`marque ${brand.trim()}`);
  }
  if (purchase.trim()) {
    const cents = parseEurosToCents(purchase);
    if (cents == null) invalid = "Prix d’achat illisible.";
    else {
      input.purchase = { mode: purchaseMode, cents };
      summary.push(purchaseMode === "chacun" ? `prix d’achat ${formatCents(cents)} chacun` : `${formatCents(cents)} d’achat répartis entre eux`);
    }
  }

  const apply = () =>
    start(async () => {
      const res = await bulkEdit(input);
      if (res.error) setMsg({ ok: false, lines: [res.error] });
      else {
        setMsg({ ok: true, lines: [`${res.changed} article${(res.changed ?? 0) > 1 ? "s" : ""} modifié${(res.changed ?? 0) > 1 ? "s" : ""} dans Vendia.`, ...(res.notes ?? [])] });
        setPriceVal("");
        setCondition("");
        setBrand("");
        setPurchase("");
      }
    });

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-5 border-t-2 border-ink pt-5">
        <h2 className="rv-h2">Ce qui change</h2>
        <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            Prix affiché
            <span className="flex gap-2">
              <select value={priceOp} onChange={(e) => setPriceOp(e.target.value as PriceOp)} className="flex-1">
                <option value="baisser">Baisser de (%)</option>
                <option value="monter">Monter de (%)</option>
                <option value="fixer">Mettre à (€)</option>
              </select>
              <input value={priceVal} onChange={(e) => setPriceVal(e.target.value)} inputMode="decimal" placeholder={priceOp === "fixer" ? "15" : "10"} className="w-20 text-right" />
            </span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            État
            <select value={condition} onChange={(e) => setCondition(e.target.value as ItemCondition | "")}>
              <option value="">Ne pas changer</option>
              {Object.entries(CONDITION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            Marque
            <input value={brand} onChange={(e) => setBrand(e.target.value)} list="bulk-brands" placeholder="Ne pas changer" />
            <datalist id="bulk-brands">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-bold sm:col-span-2">
            Prix d’achat
            <span className="flex flex-wrap items-center gap-2">
              <input value={purchase} onChange={(e) => setPurchase(e.target.value)} inputMode="decimal" placeholder="€" className="w-24 text-right" />
              {(["chacun", "repartir"] as const).map((m) => (
                <label key={m} className="flex items-center gap-1.5 text-sm font-medium">
                  <input type="radio" className="size-5" checked={purchaseMode === m} onChange={() => setPurchaseMode(m)} />
                  {m === "chacun" ? "pour chacun" : "total du lot, à répartir"}
                </label>
              ))}
            </span>
          </label>
        </div>
        <div className="rv-lot" data-on={(picked.size > 0 && summary.length > 0 && !invalid) || undefined}>
          <Button variant="primary" className={picked.size > 0 && summary.length > 0 && !invalid ? "rv-b" : undefined} onClick={apply} disabled={pending || !picked.size || !summary.length || !!invalid}>
            {pending ? "Enregistrement…" : `Appliquer à ${picked.size} article${picked.size > 1 ? "s" : ""}`}
          </Button>
          <span className={cn("flex-1 font-semibold", invalid && "text-danger")}>
            {invalid ?? (summary.length ? `Changera : ${summary.join(", ")}.` : "Remplissez au moins une case ci-dessus.")}
          </span>
          {picked.size ? (
            <button
              type="button"
              className="rv-lien"
              disabled={enCours}
              onClick={() => supprimer(items.filter((i) => picked.has(i.id)).map((i) => ({ id: i.id, enVente: ["publie", "reserve", "en_pause"].includes(i.status) })), () => setPicked(new Set()))}
            >
              Supprimer {picked.size > 1 ? `ces ${picked.size} articles` : "cet article"}
            </button>
          ) : null}
        </div>
        {msg ? (
          <div className={cn("px-5 py-4", msg.ok ? "bg-pin-soft text-pin" : "bg-danger-soft text-danger")}>
            {msg.lines.map((l) => (
              <p key={l} className="m-0">
                {l}
              </p>
            ))}
            {msg.ok ? <p className="m-0 text-xs">Rien n’a changé sur Vinted : reportez-y vous-même les nouveaux prix.</p> : null}
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-1">
        {STAGES.map((s) => (
          <button key={s.id} type="button" onClick={() => setStage(s.id)} className="rv-puce" data-on={stage === s.id || undefined}>
            {s.label}
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher : numéro, marque, taille…" className="min-w-[200px] flex-1" />
      </div>

      <div className="border-t-2 border-ink">
        <label className="flex items-center gap-4 border-b border-line py-3.5 font-bold">
          <input type="checkbox" checked={allShownPicked} onChange={toggleAll} className="size-5" />
          Tout cocher ({shown.length}) <span className="font-normal text-subtle">· {picked.size} coché{picked.size > 1 ? "s" : ""}</span>
        </label>
        <ul className="m-0 list-none p-0">
          {shown.map((i) => (
            <li key={i.id} className={cn("border-b border-line last:border-0", picked.has(i.id) && "bg-pin-soft")}>
              <label className="flex cursor-pointer items-center gap-4 py-2.5 pr-3">
                <input type="checkbox" checked={picked.has(i.id)} onChange={() => toggle(i.id)} className="size-5 shrink-0" />
                <Vignette vue={vues[i.id]} secours={i.thumbUrl} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2 leading-tight font-bold">{i.title ?? "Article sans titre"}</span>
                  <span className="truncate text-xs text-subtle">
                    {[i.numero && `N° ${i.numero}`, i.brand, i.size].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <StatusBadge status={i.status} className="hidden sm:inline-flex" />
                <span className="w-20 text-right font-bold tabular-nums">{formatCents(i.priceCents)}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <p className="m-0 text-xs text-subtle">
        Les articles vendus n’apparaissent pas ici. Pour changer un seul article, ouvrez sa fiche depuis{" "}
        <Link href="/articles" className="rv-lien">
          Articles
        </Link>
        .
      </p>
    </div>
  );
}
