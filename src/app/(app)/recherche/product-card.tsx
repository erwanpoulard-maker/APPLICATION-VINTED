"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { formatCents, formatCentsInput } from "@/lib/money";
import { temuSearchUrl, vintedSearchUrl, type MarginResult } from "@/lib/sourcing/margin";
import { TIER_LABEL, TIER_REFERENCE, type QualityTier } from "@/lib/sourcing/quality";
import type { VintedSummary } from "@/lib/sourcing/vinted";
import type { DeepAnalysis } from "@/lib/sourcing/agents";
import { cleanChoice, choiceLabel, STATE_LABEL, type StockState } from "@/lib/stock/evaluate";
import { isStockLink } from "@/lib/stock/link";
import { deleteSourcing, saveBoughtPrice, setSourcingStatus } from "./actions";
import { setStockWatch } from "./stock/actions";
import { STATE_CLS } from "./stock/stock-product";
import type { ListingProgress } from "@/lib/sourcing/store";
import { ToListing } from "./to-listing";

export interface ProductRow {
  id: string;
  source: string;
  title: string;
  category: string | null;
  search_query: string | null;
  temu_url: string | null;
  image_url: string | null;
  temu_price_cents: number | null;
  temu_sales: string | null;
  resale_low_cents: number | null;
  resale_high_cents: number | null;
  demand: number | null;
  sell_speed: string | null;
  risk_level: string;
  risk_note: string | null;
  reasoning: string | null;
  vinted_prices_cents: number[];
  analyzed_at: string | null;
  status: string;
  bought_price_cents: number | null;
  materials: string | null;
  quality_score: number | null;
  quality_tier: string | null;
  quality_note: string | null;
  durability: string | null;
  season: string | null;
  shipping_size: string | null;
  temu_rating: number | null;
  temu_reviews: number | null;
  deep_analysis: unknown;
  deep_at: string | null;
  vinted: VintedSummary | null;
  margin: MarginResult;
  /** Suivi du stock Temu (absent tant que la base n'a pas reçu ajout-suivi-stock.sql). */
  stock_watch?: boolean;
  stock_state?: string;
  stock_choice?: unknown;
  stock_left?: number | null;
}

/** Ligne « Stock : … » d'un produit suivi : mène à sa place dans « Suivi du stock ». */
function StockLine({ row }: { row: ProductRow }) {
  const linked = isStockLink(row.temu_url);
  const state = (row.stock_state && row.stock_state in STATE_LABEL ? row.stock_state : "inconnu") as StockState;
  const wanted = choiceLabel(cleanChoice(row.stock_choice));
  return (
    <Link href={`/recherche/stock#p-${row.id}`} className="flex flex-wrap items-center gap-1.5 self-start text-xs no-underline">
      <span className={cn("rounded-full px-2 py-0.5 font-semibold", linked ? STATE_CLS[state] : "bg-[#fff3d6] text-[#7a5300]")}>
        {linked ? `Stock Temu : ${STATE_LABEL[state].toLowerCase()}` : "Stock : ajoutez le lien Temu"}
        {linked && state === "stock_faible" && row.stock_left != null ? ` (${row.stock_left})` : ""}
      </span>
      {wanted ? <span className="text-subtle">{wanted}</span> : null}
      <span className="text-subtle underline">suivi du stock</span>
    </Link>
  );
}

const QUALITY_CLS: Record<QualityTier, string> = {
  tres_bas: "bg-[#fdeceb] text-[#a1281b]",
  entree: "bg-[#fff3d6] text-[#7a5300]",
  milieu: "bg-sunken text-ink",
  bon: "bg-[#e3f4e8] text-[#1d6b37]",
  premium: "bg-[#e6e9ff] text-[#2f3fe0]",
};

const SHIP: Record<string, string> = { petit: "petit colis", moyen: "colis moyen", grand: "grand colis" };

function DeepBlock({ deep }: { deep: DeepAnalysis }) {
  const q = deep.quality;
  return (
    <div className="flex flex-col gap-2 rounded-md bg-sunken p-3 text-[13px] leading-snug">
      <p className="m-0 font-semibold">{deep.verdict}</p>
      <div>
        <p className="m-0 text-xs font-semibold text-subtle">Qualité</p>
        {q.materials ? <p className="m-0">Matières : {q.materials}</p> : null}
        <p className="m-0">Finitions : {q.finishing}</p>
        <p className="m-0">Face à Zara / H&amp;M : {q.vs_mid_market}</p>
        <p className="m-0">Face au haut de gamme : {q.vs_premium}</p>
        <p className="m-0">À l’usage : {q.durability}</p>
        <p className="m-0 text-subtle">Pour le revendre en très bon état : {q.care_tips}</p>
      </div>
      <div>
        <p className="m-0 text-xs font-semibold text-subtle">Marché</p>
        <p className="m-0">{deep.market.competition}</p>
        <p className="m-0">Acheteur type : {deep.market.buyer_profile}</p>
        {deep.market.season ? <p className="m-0">Saison : {deep.market.season}</p> : null}
      </div>
      <div>
        <p className="m-0 text-xs font-semibold text-subtle">Acheter sur Temu</p>
        <p className="m-0">{deep.buy_advice}</p>
      </div>
      <div>
        <p className="m-0 text-xs font-semibold text-subtle">Annonce Vinted</p>
        <p className="m-0 font-semibold">{deep.listing.vinted_title}</p>
        <ul className="m-0 pl-4">
          {deep.listing.selling_points.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="m-0 text-subtle">Photos : {deep.listing.photo_tips.join(" · ")}</p>
      </div>
      {deep.red_flags.length ? (
        <div>
          <p className="m-0 text-xs font-semibold text-[#a1281b]">Points de vigilance</p>
          <ul className="m-0 pl-4">
            {deep.red_flags.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const VERDICT = {
  acheter: { label: "À acheter", cls: "bg-[#e3f4e8] text-[#1d6b37]" },
  tester: { label: "À tester", cls: "bg-[#fff3d6] text-[#7a5300]" },
  eviter: { label: "À éviter", cls: "bg-[#fdeceb] text-[#a1281b]" },
} as const;

const SOURCE: Record<string, string> = { tendances: "Tendances", capture: "Capture", temu: "Page Temu", saisie: "Saisie" };

export function ProductCard({ row, listing = null }: { row: ProductRow; listing?: ListingProgress | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [price, setPrice] = useState(formatCentsInput(row.bought_price_cents) ?? "");
  const m = row.margin;
  const verdict = row.analyzed_at ? VERDICT[m.verdict] : null;
  const query = row.search_query || row.title;
  const tier = row.quality_tier && row.quality_tier in TIER_LABEL ? (row.quality_tier as QualityTier) : null;
  const deep = row.deep_analysis && typeof row.deep_analysis === "object" ? (row.deep_analysis as DeepAnalysis) : null;
  const [deepBusy, setDeepBusy] = useState(false);

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });

  const runDeep = async () => {
    setDeepBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/recherche/fiche", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: row.id }) });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok || json?.error) setError(json?.error ?? "L’analyse n’a pas abouti, réessayez.");
      router.refresh();
    } finally {
      setDeepBusy(false);
    }
  };

  const reanalyze = () =>
    start(async () => {
      setError(null);
      const res = await fetch("/api/recherche/analyser", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: [row.id] }) });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok || json?.error) setError(json?.error ?? "L’analyse n’a pas abouti.");
      router.refresh();
    });

  return (
    <Card className={cn("gap-3", row.status === "ecarte" && "opacity-60", pending && "opacity-70")}>
      <div className="flex gap-3">
        {row.image_url ? (
          <span className="size-20 shrink-0 overflow-hidden rounded-xl bg-sunken shadow-[inset_0_0_0_1px_rgb(11_11_12/0.06)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={row.image_url} alt="" referrerPolicy="no-referrer" className="vd-zoom size-full object-cover" />
          </span>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {verdict ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", verdict.cls)}>{verdict.label}</span> : <span className="rounded-full bg-sunken px-2 py-0.5 text-xs">En attente d’analyse</span>}
            {row.analyzed_at ? <span className="text-xs tabular-nums text-subtle">note {m.score}/100</span> : null}
            {row.status === "garde" ? <span className="rounded-full bg-sunken px-2 py-0.5 text-xs">Gardé</span> : null}
            {row.status === "achete" ? <span className="rounded-full bg-pin px-2 py-0.5 text-xs text-white">Acheté</span> : null}
            <span className="text-xs text-subtle">{[SOURCE[row.source], row.category].filter(Boolean).join(" · ")}</span>
          </div>
          <h3 className="m-0 text-[15px] leading-snug font-semibold">{row.title}</h3>
          {row.risk_level !== "ok" ? (
            <p className={cn("m-0 text-xs", row.risk_level === "interdit" ? "text-[#a1281b]" : "text-[#7a5300]")}>
              {row.risk_level === "interdit" ? "⛔ Interdit : " : "⚠️ Attention : "}
              {row.risk_note ?? "à vérifier avant d’acheter."}
            </p>
          ) : null}
          {row.stock_watch ? <StockLine row={row} /> : null}
        </div>
      </div>

      <dl className="m-0 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-subtle">{row.bought_price_cents != null ? "Payé" : "Prix Temu"}</dt>
          <dd className="m-0 font-semibold tabular-nums">{formatCents(row.bought_price_cents ?? row.temu_price_cents)}</dd>
          {row.temu_sales ? <dd className="m-0 text-xs text-subtle">{row.temu_sales}</dd> : null}
        </div>
        <div>
          <dt className="text-xs text-subtle">Revente Vinted</dt>
          <dd className="m-0 font-semibold tabular-nums">{formatCents(m.saleCents)}</dd>
          <dd className="m-0 text-xs text-subtle">
            {m.saleSource === "vinted"
              ? `relevé : ${row.vinted?.prices.length ?? row.vinted_prices_cents.length} annonces, ${formatCents(row.vinted?.typicalCents ?? null)} demandé`
              : row.resale_low_cents != null && row.resale_high_cents != null
                ? `estimé ${formatCents(row.resale_low_cents, { round: true })} à ${formatCents(row.resale_high_cents, { round: true })}`
                : "estimation"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-subtle">Bénéfice</dt>
          <dd className={cn("m-0 font-bold tabular-nums", (m.profitCents ?? 0) > 0 ? "text-[#1d6b37]" : "text-[#a1281b]")}>{formatCents(m.profitCents)}</dd>
          {m.roi != null ? <dd className="m-0 text-xs text-subtle">{m.roi >= 0 ? `+${Math.round(m.roi * 100)} % de la mise` : "à perte"}</dd> : null}
        </div>
      </dl>

      {row.analyzed_at ? (
        <p className="m-0 text-xs text-subtle">
          <span title="Demande sur Vinted">{"★".repeat(row.demand ?? 0)}{"☆".repeat(5 - (row.demand ?? 0))}</span>
          {row.sell_speed ? ` · se vend en ${row.sell_speed.replace(/^en /, "")}` : ""}
          {row.reasoning ? ` · ${row.reasoning}` : ""}
        </p>
      ) : null}

      {tier || row.materials ? (
        <div className="flex flex-col gap-1 text-xs">
          <p className="m-0 flex flex-wrap items-center gap-1.5">
            {tier ? (
              <span className={cn("rounded-full px-2 py-0.5 font-semibold", QUALITY_CLS[tier])} title={TIER_REFERENCE[tier]}>
                Qualité {row.quality_score ?? "?"}/10 · {TIER_LABEL[tier]}
              </span>
            ) : null}
            {tier ? <span className="text-subtle">{TIER_REFERENCE[tier]}</span> : null}
            {row.materials ? <span className="text-subtle">· {row.materials}</span> : null}
          </p>
          {row.quality_note ? <p className="m-0 text-subtle">{row.quality_note}</p> : null}
          {row.durability ? <p className="m-0 text-subtle">À l’usage : {row.durability}</p> : null}
        </div>
      ) : null}

      {row.season || row.shipping_size || row.temu_rating || row.vinted ? (
        <p className="m-0 text-xs text-subtle">
          {[
            row.season ? `Saison : ${row.season}` : null,
            row.shipping_size ? SHIP[row.shipping_size] : null,
            row.temu_rating ? `Temu ${row.temu_rating}/5${row.temu_reviews ? ` (${row.temu_reviews} avis)` : ""}` : null,
            row.vinted
              ? `Vinted : ${row.vinted.count} annonces, ${Math.round(row.vinted.newShare * 100)} % en neuf${row.vinted.favAvg != null ? `, ${row.vinted.favAvg} favoris par annonce (médiane)` : ""}`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}

      {deep ? (
        <details open={false}>
          <summary className="cursor-pointer text-xs font-semibold">Analyse approfondie</summary>
          <div className="mt-2">
            <DeepBlock deep={deep} />
          </div>
        </details>
      ) : null}

      {listing ? <ToListing productId={row.id} progress={listing} forbidden={row.risk_level === "interdit"} /> : null}

      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <button
          type="button"
          disabled={deepBusy}
          className="rounded-full bg-pin px-3 py-1 font-semibold text-white disabled:opacity-60"
          onClick={runDeep}
          title="Recherche web, photo et matières : 1 à 2 minutes"
        >
          {deepBusy ? "Analyse en cours (1 à 2 min)…" : deep ? "Refaire l’analyse approfondie" : "Analyse approfondie"}
        </button>
        <a className="rounded-full border border-line-strong px-3 py-1 no-underline hover:bg-sunken" href={row.temu_url ?? temuSearchUrl(query)} target="_blank" rel="noreferrer">
          Voir sur Temu
        </a>
        <a className="rounded-full border border-line-strong px-3 py-1 no-underline hover:bg-sunken" href={vintedSearchUrl(query)} target="_blank" rel="noreferrer" title="Sur ordinateur, l’extension Vendia peut relever les prix de cette page">
          Vérifier sur Vinted
        </a>
        {row.status !== "garde" && row.status !== "achete" ? (
          <button type="button" title="Vous le choisissez pour le vendre : son stock Temu sera suivi" className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken" onClick={() => run(() => setSourcingStatus(row.id, "garde"))}>
            Garder
          </button>
        ) : null}
        {row.stock_watch === false && (row.status === "garde" || row.status === "achete") ? (
          <button type="button" className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken" onClick={() => run(() => setStockWatch(row.id, true))}>
            Suivre le stock
          </button>
        ) : null}
        {row.status !== "ecarte" ? (
          <button type="button" className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken" onClick={() => run(() => setSourcingStatus(row.id, "ecarte"))}>
            Écarter
          </button>
        ) : (
          <button type="button" className="rounded-full border border-line-strong px-3 py-1 hover:bg-sunken" onClick={() => run(() => setSourcingStatus(row.id, "nouveau"))}>
            Remettre
          </button>
        )}
        <details className="relative">
          <summary className="cursor-pointer list-none rounded-full border border-line-strong px-3 py-1 hover:bg-sunken">Plus…</summary>
          <div className="mt-2 flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => saveBoughtPrice(row.id, price));
              }}
            >
              <label className="text-xs text-subtle" htmlFor={`paid-${row.id}`}>
                Acheté pour
              </label>
              <input id={`paid-${row.id}`} inputMode="decimal" className="h-8 w-20 rounded-md border border-line-strong px-2 text-sm" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="€" />
              <button type="submit" className="rounded-full bg-pin px-3 py-1 text-xs font-semibold text-white">
                OK
              </button>
            </form>
            <button type="button" className="text-left text-xs underline" onClick={reanalyze}>
              Refaire l’estimation
            </button>
            {row.stock_watch ? (
              <button type="button" className="text-left text-xs underline" onClick={() => run(() => setStockWatch(row.id, false))}>
                Arrêter le suivi du stock
              </button>
            ) : null}
            <button type="button" className="text-left text-xs text-[#a1281b] underline" onClick={() => run(() => deleteSourcing([row.id]))}>
              Supprimer de la liste
            </button>
          </div>
        </details>
      </div>
      {error ? <p className="m-0 text-xs text-[#a1281b]">{error}</p> : null}
    </Card>
  );
}
