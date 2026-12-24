import { Suspense } from "react";
import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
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
  const sort: Sort = SORTS.some((x) => x.key === params.tri) ? (params.tri as Sort) : "note";
  const { rows, settings, dbReady } = await listSourcing();
  // Sans choix de sa part, on ouvre « À acheter », ou « Tous » quand rien n'est à acheter.
  const aAcheter = rows.some((r) => r.status !== "ecarte" && r.status !== "achete" && r.margin.verdict === "acheter");
  const view: View = VIEWS.some((v) => v.key === params.vue) ? (params.vue as View) : aAcheter ? "acheter" : "tous";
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
    <>
      {!dbReady ? (
        <Card className="bg-jaune px-5 py-4">
          <p className="m-0 text-sm">
            Il manque une petite mise à jour de la base : collez le fichier <strong>ajout-recherche-produits.sql</strong> dans Supabase (SQL Editor, New query, Run), puis rechargez cette page.
          </p>
        </Card>
      ) : null}

      <SearchWorkspace pending={pending} />

      <section className="mt-4 flex flex-col gap-6">
        <div>
          <h2 className="rv-h2">
            {rows.length} produit{rows.length > 1 ? "s" : ""} étudié{rows.length > 1 ? "s" : ""}
            {toBuy.length ? `, ${toBuy.length} à acheter` : ""}
          </h2>
          {avgTop != null ? (
            <p className="rv-soush mb-0!">
              Les meilleurs laissent en moyenne <b className="text-ink">{formatCents(avgTop, { round: true })}</b> par vente.
              {bought.length ? ` Ceux que vous avez achetés : ${formatCents(bought.reduce((s, r) => s + (r.margin.profitCents ?? 0), 0), { round: true })} de bénéfice prévu.` : ""}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <nav className="rv-puces" aria-label="Filtrer">
            {VIEWS.map((v) => (
              <Link key={v.key} href={`/recherche?vue=${v.key}&tri=${sort}`} className="rv-puce" data-on={v.key === view || undefined}>
                {v.label} <small>{count(v.key)}</small>
              </Link>
            ))}
          </nav>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm md:ml-auto" aria-label="Trier">
            Trier par
            {SORTS.map((x) => (
              <Link key={x.key} href={`/recherche?vue=${view}&tri=${x.key}`} className={x.key === sort ? "rv-lien" : "text-subtle no-underline hover:text-ink"}>
                {x.label.toLowerCase()}
              </Link>
            ))}
          </nav>
        </div>


      {visible.length === 0 ? (
        <EmptyState title={rows.length ? "Rien dans cette vue" : "Aucun produit pour l’instant"}>
          {rows.length
            ? "Essayez la vue « Tous », ou lancez une nouvelle recherche."
            : "Lancez « Chercher les tendances » ci-dessus, ou ajoutez des captures d’écran de Temu."}
        </EmptyState>
      ) : (
        <div className="rv-produits">
          {visible.map((r, i) => (
            <ProductCard key={r.id} rang={i + 1} row={r} listing={progress.get(r.id) ?? null} />
          ))}
        </div>
      )}
      </section>

      <Card>
        <CardTitle aside="utilisés pour le verdict « À acheter »">Réglages du calcul</CardTitle>
        <SettingsForm minProfit={formatCentsInput(settings.minProfitCents) ?? "5"} costPerSale={formatCentsInput(settings.costPerSaleCents) ?? "0,30"} />
        <p className="m-0 mt-5 max-w-[62em] text-sm text-subtle">
          La note sur 100 suit les critères des outils de recherche produits, adaptés à l’occasion : bénéfice (35), rentabilité de la mise (15), demande et favoris Vinted (20), qualité qui tient à l’usage (15), prix de revente entre 15 et 30 €, là où Vinted vend le plus vite (10), petit colis (5).
          La qualité se lit d’abord sur la composition (fiche Temu), puis l’IA l’affine d’après les finitions et les avis.
          Bénéfice = prix de revente − prix payé sur Temu − frais par vente (emballage). Sur Vinted, un particulier ne paie pas de frais de vente : l’acheteur paie la protection et le port.
          Les prix relevés sur Vinted sont des prix demandés : Vendia compte 15 % de moins pour les offres. Au-delà de 30 ventes ou 2 000 € par an, Vinted transmet vos ventes aux impôts (DAC7) : c’est le moment de regarder le statut de micro-entrepreneur.
        </p>
      </Card>
    </>
  );
}
