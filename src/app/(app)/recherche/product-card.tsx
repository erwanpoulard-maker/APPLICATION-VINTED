"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { couleurs } from "@/lib/revers/champs";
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
      <span className={cn("px-2.5 py-1 font-bold", linked ? STATE_CLS[state] : "bg-warn-soft text-warn-ink")}>
        {linked ? `Stock Temu : ${STATE_LABEL[state].toLowerCase()}` : "Stock : ajoutez le lien Temu"}
        {linked && state === "stock_faible" && row.stock_left != null ? ` (${row.stock_left})` : ""}
      </span>
      {wanted ? <span className="text-subtle">{wanted}</span> : null}
      <span className="text-subtle underline">suivi du stock</span>
    </Link>
  );
}

const QUALITY_CLS: Record<QualityTier, string> = {
  tres_bas: "bg-danger-soft text-danger",
  entree: "bg-warn-soft text-warn-ink",
  milieu: "bg-sunken text-ink",
  bon: "bg-ciel text-ink",
  premium: "bg-pin-soft text-pin",
};

const SHIP: Record<string, string> = { petit: "petit colis", moyen: "colis moyen", grand: "grand colis" };

function DeepBlock({ deep }: { deep: DeepAnalysis }) {
  const q = deep.quality;
  return (
    <div className="flex flex-col gap-4 bg-sunken p-5 text-sm">
      <p className="m-0 font-bold">{deep.verdict}</p>
      <div>
        <p className="m-0 mb-1 font-bold">Qualité</p>
        {q.materials ? <p className="m-0">Matières : {q.materials}</p> : null}
        <p className="m-0">Finitions : {q.finishing}</p>
        <p className="m-0">Face à Zara / H&amp;M : {q.vs_mid_market}</p>
        <p className="m-0">Face au haut de gamme : {q.vs_premium}</p>
        <p className="m-0">À l’usage : {q.durability}</p>
        <p className="m-0 text-subtle">Pour le revendre en très bon état : {q.care_tips}</p>
      </div>
      <div>
        <p className="m-0 mb-1 font-bold">Marché</p>
        <p className="m-0">{deep.market.competition}</p>
        <p className="m-0">Acheteur type : {deep.market.buyer_profile}</p>
        {deep.market.season ? <p className="m-0">Saison : {deep.market.season}</p> : null}
      </div>
      <div>
        <p className="m-0 mb-1 font-bold">Acheter sur Temu</p>
        <p className="m-0">{deep.buy_advice}</p>
      </div>
      <div>
        <p className="m-0 mb-1 font-bold">Annonce Vinted</p>
        <p className="m-0 font-bold">{deep.listing.vinted_title}</p>
        <ul className="m-0 pl-5">
          {deep.listing.selling_points.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="m-0 text-subtle">Photos : {deep.listing.photo_tips.join(" · ")}</p>
      </div>
      {deep.red_flags.length ? (
        <div>
          <p className="m-0 mb-1 font-bold text-danger">Points de vigilance</p>
          <ul className="m-0 pl-5">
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
  acheter: { label: "À acheter", cls: "bg-pin text-white" },
  tester: { label: "À tester", cls: "bg-white text-ink" },
  eviter: { label: "À éviter", cls: "bg-ink text-white" },
} as const;

const SOURCE: Record<string, string> = { tendances: "Tendances", capture: "Capture", temu: "Page Temu", saisie: "Saisie" };

export function ProductCard({ row, rang = 0, listing = null }: { row: ProductRow; rang?: number; listing?: ListingProgress | null }) {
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
    <article className={cn("rv-produit", row.status === "ecarte" && "opacity-60", pending && "opacity-70")}>
      <div className="rv-objet" style={couleurs(rang)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {row.image_url ? <img src={row.image_url} alt="" referrerPolicy="no-referrer" loading="lazy" /> : <span>{(row.category ?? row.title).split(" ")[0]}</span>}
        <b className={cn(verdict ? verdict.cls : "bg-white text-ink")}>{verdict ? verdict.label : "En attente"}</b>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <header className="flex flex-col gap-1.5">
          <span className="text-xs text-subtle">
            {[row.analyzed_at ? `Note ${m.score}/100` : null, row.status === "garde" ? "Gardé" : row.status === "achete" ? "Acheté" : null, SOURCE[row.source], row.category].filter(Boolean).join(" · ")}
          </span>
          <h3 className="m-0 text-[22px] leading-[1.12] font-bold tracking-[-.015em]">{row.title}</h3>
          {row.risk_level !== "ok" ? (
            <p className={cn("m-0 px-3 py-2 text-sm font-semibold", row.risk_level === "interdit" ? "bg-danger-soft text-danger" : "bg-jaune text-ink")}>
              {row.risk_level === "interdit" ? "Interdit sur Vinted : " : "Attention : "}
              {row.risk_note ?? "à vérifier avant d’acheter."}
            </p>
          ) : null}
          {row.stock_watch ? <StockLine row={row} /> : null}
        </header>

        <dl className="rv-compte">
          <div>
            <dt>{row.bought_price_cents != null ? "Payé" : "Prix Temu"}</dt>
            <dd>{formatCents(row.bought_price_cents ?? row.temu_price_cents)}</dd>
            {row.temu_sales ? <small>{row.temu_sales}</small> : null}
          </div>
          <div>
            <dt>Revente Vinted</dt>
            <dd>{formatCents(m.saleCents)}</dd>
            <small>
              {m.saleSource === "vinted"
                ? `relevé sur ${row.vinted?.prices.length ?? row.vinted_prices_cents.length} annonces, ${formatCents(row.vinted?.typicalCents ?? null)} demandé`
                : row.resale_low_cents != null && row.resale_high_cents != null
                  ? `estimé ${formatCents(row.resale_low_cents, { round: true })} à ${formatCents(row.resale_high_cents, { round: true })}`
                  : "estimation"}
            </small>
          </div>
          <div className={row.risk_level === "interdit" ? "text-subtle line-through" : (m.profitCents ?? 0) > 0 ? "text-pin" : "text-danger"}>
            <dt>Bénéfice</dt>
            <dd>{formatCents(m.profitCents)}</dd>
            {m.roi != null ? <small>{m.roi >= 0 ? `+${Math.round(m.roi * 100)} % de la mise` : "à perte"}</small> : null}
          </div>
        </dl>

      {row.analyzed_at ? (
        <p className="m-0 text-sm">
          <b>Demande {row.demand ?? 0}/5</b>
          {row.sell_speed ? `, se vend en ${row.sell_speed.replace(/^en /, "")}` : ""}
          {row.reasoning ? `. ${row.reasoning}` : ""}
        </p>
      ) : null}

      {tier || row.materials ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <p className="m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {tier ? (
              <span className={cn("px-2.5 py-1 text-xs font-bold", QUALITY_CLS[tier])} title={TIER_REFERENCE[tier]}>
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
        <p className="m-0 text-sm text-subtle">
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
          <summary className="rv-lien cursor-pointer">Lire l’analyse approfondie</summary>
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
          className="rv-btn rv-k rv-revers"
          onClick={runDeep}
          title="Recherche web, photo et matières : 1 à 2 minutes"
        >
          {deepBusy ? "Analyse en cours (1 à 2 min)…" : deep ? "Refaire l’analyse approfondie" : "Analyse approfondie"}
        </button>
        <a className="rv-outil no-underline" href={row.temu_url ?? temuSearchUrl(query)} target="_blank" rel="noreferrer">
          Voir sur Temu
        </a>
        <a className="rv-outil no-underline" href={vintedSearchUrl(query)} target="_blank" rel="noreferrer" title="Sur ordinateur, l’extension Vendia peut relever les prix de cette page">
          Vérifier sur Vinted
        </a>
        {row.status !== "garde" && row.status !== "achete" ? (
          <button type="button" title="Vous le choisissez pour le vendre : son stock Temu sera suivi" className="rv-outil" onClick={() => run(() => setSourcingStatus(row.id, "garde"))}>
            Garder
          </button>
        ) : null}
        {row.stock_watch === false && (row.status === "garde" || row.status === "achete") ? (
          <button type="button" className="rv-outil" onClick={() => run(() => setStockWatch(row.id, true))}>
            Suivre le stock
          </button>
        ) : null}
        {row.status !== "ecarte" ? (
          <button type="button" className="rv-outil" onClick={() => run(() => setSourcingStatus(row.id, "ecarte"))}>
            Écarter
          </button>
        ) : (
          <button type="button" className="rv-outil" onClick={() => run(() => setSourcingStatus(row.id, "nouveau"))}>
            Remettre
          </button>
        )}
        <details className="relative">
          <summary className="rv-outil cursor-pointer list-none">Plus</summary>
          <div className="absolute right-0 z-10 mt-1 flex w-max flex-col items-start gap-3 border-2 border-ink bg-white p-4">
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
              <input id={`paid-${row.id}`} inputMode="decimal" className="w-20" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="€" />
              <button type="submit" className="rv-outil">
                OK
              </button>
            </form>
            <button type="button" className="rv-lien" onClick={reanalyze}>
              Refaire l’estimation
            </button>
            {row.stock_watch ? (
              <button type="button" className="rv-lien" onClick={() => run(() => setStockWatch(row.id, false))}>
                Arrêter le suivi du stock
              </button>
            ) : null}
            <button type="button" className="rv-lien text-danger" onClick={() => run(() => deleteSourcing([row.id]))}>
              Supprimer de la liste
            </button>
          </div>
        </details>
      </div>
      {error ? <p className="m-0 font-bold text-danger">{error}</p> : null}
      </div>
    </article>
  );
}
