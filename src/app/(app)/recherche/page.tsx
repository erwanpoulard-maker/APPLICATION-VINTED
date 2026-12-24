import { Suspense } from "react";
import Link from "next/link";
import { Card, CardTitle, Kpi } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { formatCents, formatCentsInput } from "@/lib/money";
import { listingProgress, listSourcing } from "@/lib/sourcing/store";
import { SearchWorkspace } from "./search-workspace";
import { ProductCard } from "./product-card";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Trouver des produits" };

const VIEWS = [
  { key: "acheter", label: "À acheter" },
  { key: "tous", label: "Tous" },
  { key: "garde", label: "Gardés" },
  { key: "achete", label: "Achetés" },
  { key: "ecarte", label: "Écartés" },
] as const;
type View = (typeof VIEWS)[number]["key"];

const SORTS = [
  { key: "note", label: "Meilleure note" },
  { key: "benefice", label: "Bénéfice" },
  { key: "qualite", label: "Qualité" },
  { key: "demande", label: "Demande" },
  { key: "recent", label: "Plus récents" },
] as const;
type Sort = (typeof SORTS)[number]["key"];

export default function RecherchePage({ searchParams }: PageProps<"/recherche">) {
  return (
    <>
      <PageHeader
        title="Trouver des produits"
        description="Des produits à acheter sur Temu, à utiliser, puis à revendre d’occasion sur Vinted. Vendia cherche les tendances, estime le prix de revente et calcule ce qu’il vous reste."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/recherche">["searchParams"] }) {
  const params = await searchParams;
  const view: View = VIEWS.some((v) => v.key === params.vue) ? (params.vue as View) : "acheter";
  const sort: Sort = SORTS.some((x) => x.key === params.tri) ? (params.tri as Sort) : "note";
  const { rows, settings, dbReady } = await listSourcing();
  const pending = rows.filter((r) => !r.analyzed_at).length;

  const visible = rows
    .filter((r) => {
      if (view === "tous") return r.status !== "ecarte";
      if (view === "acheter") return r.status !== "ecarte" && r.status !== "achete" && r.margin.verdict === "acheter";
      return r.status === view;
    })
    .sort((a, b) => {
      const byScore = b.margin.score - a.margin.score;
      const byProfit = (b.margin.profitCents ?? -1e9) - (a.margin.profitCents ?? -1e9);
      if (sort === "benefice") return byProfit || byScore;
      if (sort === "qualite") return (b.quality_score ?? 0) - (a.quality_score ?? 0) || byScore;
      if (sort === "demande") return (b.demand ?? 0) - (a.demand ?? 0) || byScore;
      if (sort === "recent") return b.created_at.localeCompare(a.created_at);
      return byScore || byProfit;
    });

  const progress = await listingProgress(visible.filter((r) => r.status === "garde" || r.status === "achete"));

  const toBuy = rows.filter((r) => r.status !== "ecarte" && r.margin.verdict === "acheter");
  const top = [...toBuy].sort((a, b) => b.margin.score - a.margin.score).slice(0, 10);
  const avgTop = top.length ? Math.round(top.reduce((s, r) => s + (r.margin.profitCents ?? 0), 0) / top.length) : null;
  const bought = rows.filter((r) => r.status === "achete");
  const count = (k: View) =>
    k === "tous" ? rows.filter((r) => r.status !== "ecarte").length : k === "acheter" ? toBuy.filter((r) => r.status !== "achete").length : rows.filter((r) => r.status === k).length;

  return (
    <div className="flex flex-col gap-4">
      {!dbReady ? (
        <Card className="border-[#f1d9a6] bg-[#fff8e8]">
          <p className="m-0 text-sm">
            Il manque une petite mise à jour de la base : collez le fichier <strong>ajout-recherche-produits.sql</strong> dans Supabase (SQL Editor → New query → Run), puis rechargez cette page.
          </p>
        </Card>
      ) : null}

      <SearchWorkspace pending={pending} />

      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        <Kpi label="Produits étudiés" value={rows.length} hint={pending ? `${pending} en attente d’analyse` : "tous analysés"} />
        <Kpi label="À acheter" value={toBuy.length} hint={`bénéfice ≥ ${formatCents(settings.minProfitCents, { round: true })}, demande correcte`} />
        <Kpi dark label="Bénéfice moyen" value={avgTop != null ? formatCents(avgTop, { round: true }) : "–"} hint="par vente, sur les 10 meilleurs" />
        <Kpi label="Achetés" value={bought.length} hint={bought.length ? `${formatCents(bought.reduce((s, r) => s + (r.margin.profitCents ?? 0), 0), { round: true })} de bénéfice prévu` : "à suivre ensuite dans Articles"} />
      </section>

      <nav className="flex flex-wrap gap-1.5" aria-label="Filtrer">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={`/recherche?vue=${v.key}&tri=${sort}`}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm no-underline transition-[background-color,box-shadow,transform] duration-300 active:scale-95",
              v.key === view ? "border-pin bg-pin bg-[image:var(--pin-grad)] text-white shadow-[0_8px_20px_-12px_rgb(29_51_240/0.9)]" : "border-line-strong bg-surface text-ink hover:bg-sunken",
            )}
          >
            {v.label} <span className="tabular-nums opacity-70">{count(v.key)}</span>
          </Link>
        ))}
        <span className="ml-auto flex flex-wrap items-center gap-1 text-xs text-subtle">
          Trier :
          {SORTS.map((x) => (
            <Link key={x.key} href={`/recherche?vue=${view}&tri=${x.key}`} className={cn("rounded-full px-2 py-1 no-underline", x.key === sort ? "bg-sunken font-semibold text-ink" : "text-subtle")}>
              {x.label}
            </Link>
          ))}
        </span>
      </nav>

      {visible.length === 0 ? (
        <EmptyState title={rows.length ? "Rien dans cette vue" : "Aucun produit pour l’instant"}>
          {rows.length
            ? "Essayez la vue « Tous », ou lancez une nouvelle recherche."
            : "Lancez « Chercher les tendances » ci-dessus, ou ajoutez des captures d’écran de Temu."}
        </EmptyState>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map((r) => (
            <ProductCard key={r.id} row={r} listing={progress.get(r.id) ?? null} />
          ))}
        </div>
      )}

      <Card>
        <CardTitle aside="utilisés pour le verdict « À acheter »">Réglages du calcul</CardTitle>
        <SettingsForm minProfit={formatCentsInput(settings.minProfitCents) ?? "5"} costPerSale={formatCentsInput(settings.costPerSaleCents) ?? "0,30"} />
        <p className="m-0 mt-3 text-xs text-subtle">
          La note sur 100 suit les critères des outils de recherche produits, adaptés à l’occasion : bénéfice (35), rentabilité de la mise (15), demande et favoris Vinted (20), qualité qui tient à l’usage (15), prix de revente entre 15 et 30 €, là où Vinted vend le plus vite (10), petit colis (5).
          La qualité se lit d’abord sur la composition (fiche Temu), puis l’IA l’affine d’après les finitions et les avis.
          Bénéfice = prix de revente − prix payé sur Temu − frais par vente (emballage). Sur Vinted, un particulier ne paie pas de frais de vente : l’acheteur paie la protection et le port.
          Les prix relevés sur Vinted sont des prix demandés : Vendia compte 15 % de moins pour les offres. Au-delà de 30 ventes ou 2 000 € par an, Vinted transmet vos ventes aux impôts (DAC7) : c’est le moment de regarder le statut de micro-entrepreneur.
        </p>
      </Card>
    </div>
  );
}
