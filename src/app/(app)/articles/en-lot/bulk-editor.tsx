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
import { bulkEdit, type BulkInput } from "./actions";

export interface BulkItem {
  id: string;
  code: string;
  title: string | null;
  status: ItemStatus;
  brand: string | null;
  category: string | null;
  size: string | null;
  storage: string | null;
  priceCents: number | null;
  thumbUrl: string | null;
}

const STAGES = STOCK_VIEWS.filter((v) => v.id === "tout" || v.id === "creation" || v.id === "vente");
const field = "h-10 rounded-md border border-line-strong bg-surface px-2.5 text-sm outline-none focus:border-pin";

export function BulkEditor({ items, brands }: { items: BulkItem[]; brands: string[] }) {
  const [stage, setStage] = useState<string>("tout");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [priceOp, setPriceOp] = useState<PriceOp>("baisser");
  const [priceVal, setPriceVal] = useState("");
  const [storage, setStorage] = useState("");
  const [condition, setCondition] = useState<"" | ItemCondition>("");
  const [brand, setBrand] = useState("");
  const [purchase, setPurchase] = useState("");
  const [purchaseMode, setPurchaseMode] = useState<"chacun" | "repartir">("chacun");
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const [pending, start] = useTransition();

  const shown = useMemo(() => {
    const statuses = STAGES.find((s) => s.id === stage)?.statuses;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((i) => {
      if (statuses && !statuses.includes(i.status)) return false;
      const hay = [i.code, i.title, i.brand, i.category, i.size, i.storage].join(" ").toLowerCase();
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
  if (storage.trim()) {
    input.storage = storage;
    summary.push(`bac « ${storage.trim()} »`);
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
        setStorage("");
        setCondition("");
        setBrand("");
        setPurchase("");
      }
    });

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
        <h2 className="m-0 text-[15px] font-semibold">Ce qui change</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs font-[550] text-subtle">
            Prix affiché
            <span className="flex gap-2">
              <select value={priceOp} onChange={(e) => setPriceOp(e.target.value as PriceOp)} className={cn(field, "flex-1")}>
                <option value="baisser">Baisser de (%)</option>
                <option value="monter">Monter de (%)</option>
                <option value="fixer">Mettre à (€)</option>
              </select>
              <input value={priceVal} onChange={(e) => setPriceVal(e.target.value)} inputMode="decimal" placeholder={priceOp === "fixer" ? "15" : "10"} className={cn(field, "w-20 text-right")} />
            </span>
          </label>
          <label className="flex flex-col gap-1 text-xs font-[550] text-subtle">
            Bac de rangement
            <input value={storage} onChange={(e) => setStorage(e.target.value)} placeholder="ex. B3" className={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-[550] text-subtle">
            État
            <select value={condition} onChange={(e) => setCondition(e.target.value as ItemCondition | "")} className={field}>
              <option value="">Ne pas changer</option>
              {Object.entries(CONDITION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-[550] text-subtle">
            Marque
            <input value={brand} onChange={(e) => setBrand(e.target.value)} list="bulk-brands" placeholder="Ne pas changer" className={field} />
            <datalist id="bulk-brands">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1 text-xs font-[550] text-subtle sm:col-span-2">
            Prix d’achat
            <span className="flex flex-wrap items-center gap-2">
              <input value={purchase} onChange={(e) => setPurchase(e.target.value)} inputMode="decimal" placeholder="€" className={cn(field, "w-24 text-right")} />
              {(["chacun", "repartir"] as const).map((m) => (
                <label key={m} className="flex items-center gap-1.5 text-sm font-normal text-ink">
                  <input type="radio" checked={purchaseMode === m} onChange={() => setPurchaseMode(m)} />
                  {m === "chacun" ? "pour chacun" : "total du lot, à répartir"}
                </label>
              ))}
            </span>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <Button variant="primary" onClick={apply} disabled={pending || !picked.size || !summary.length || !!invalid}>
            {pending ? "Enregistrement…" : `Appliquer à ${picked.size} article${picked.size > 1 ? "s" : ""}`}
          </Button>
          <span className={cn("text-sm", invalid ? "text-[#a1281b]" : "text-muted")}>
            {invalid ?? (summary.length ? `Changera : ${summary.join(", ")}.` : "Remplis au moins une case ci-dessus.")}
          </span>
        </div>
        {msg ? (
          <div className={cn("rounded-md px-3 py-2 text-sm", msg.ok ? "bg-pin-soft text-pin" : "bg-[#fdf0ee] text-[#a1281b]")}>
            {msg.lines.map((l) => (
              <p key={l} className="m-0">
                {l}
              </p>
            ))}
            {msg.ok ? <p className="m-0 text-xs">Rien n’a changé sur Vinted : reporte-y toi-même les nouveaux prix.</p> : null}
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {STAGES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStage(s.id)}
            className={cn(
              "rounded-md border px-3 py-1.5 text-[13px] font-[550] transition-colors",
              stage === s.id ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-muted hover:bg-sunken",
            )}
          >
            {s.label}
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher : marque, bac, taille…" className={cn(field, "min-w-[200px] flex-1")} />
      </div>

      <div className="rounded-lg border border-line bg-surface">
        <label className="flex items-center gap-3 border-b border-line px-3 py-2.5 text-sm font-[550]">
          <input type="checkbox" checked={allShownPicked} onChange={toggleAll} className="size-4" />
          Tout cocher ({shown.length}) <span className="font-normal text-subtle">· {picked.size} coché{picked.size > 1 ? "s" : ""}</span>
        </label>
        <ul className="m-0 list-none p-0">
          {shown.map((i) => (
            <li key={i.id} className={cn("border-b border-line last:border-0", picked.has(i.id) && "bg-pin-soft/50")}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                <input type="checkbox" checked={picked.has(i.id)} onChange={() => toggle(i.id)} className="size-4 shrink-0" />
                {i.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.thumbUrl} alt="" className="size-10 shrink-0 rounded object-cover" />
                ) : (
                  <span className="size-10 shrink-0 rounded bg-sunken" />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-[550]">{i.title ?? "Article sans titre"}</span>
                  <span className="truncate font-mono text-xs text-subtle">
                    {[i.code, i.brand, i.size, i.storage ? `bac ${i.storage}` : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <StatusBadge status={i.status} className="hidden sm:inline-flex" />
                <span className="w-16 text-right text-sm tabular-nums">{formatCents(i.priceCents)}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <p className="m-0 text-xs text-subtle">
        Les articles vendus n’apparaissent pas ici. Pour changer un seul article, ouvre sa fiche depuis{" "}
        <Link href="/articles" className="text-pin">
          Articles
        </Link>
        .
      </p>
    </div>
  );
}
