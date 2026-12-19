import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Card, CardTitle, Kpi } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listPerformance, listSalesReport } from "@/lib/data/performance";
import { groupStats, stockAges } from "@/lib/domain/performance";
import { formatCents } from "@/lib/money";
import { StatsSheet } from "./stats-sheet";
import { AllShopsMoney } from "@/components/shops/all-shops-money";

export const metadata = { title: "Performance" };

export default function PerformancePage({
  searchParams,
}: PageProps<"/performance">) {
  return (
    <>
      <PageHeader
        title="Performance"
        description="Recopie ici les vues et favoris que Vinted affiche sous chaque annonce : Vendia te dit quoi faire de chacune. Plus bas, ce qui se vend le mieux. Vendia ne lit pas Vinted et n’y change rien."
      />
      <Suspense fallback={null}>
        <AllShopsMoney period="depuis le début" />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Listings />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function now() {
  await connection();
  return Date.now();
}

async function Listings() {
  const rows = await listPerformance(await now());
  if (rows === null) return <EmptyState title="Base de données non branchée" />;
  if (rows.length === 0)
    return (
      <EmptyState title="Aucune annonce en vente">
        Après avoir publié un article sur Vinted, clique « Marquer en vente »
        sur sa fiche : il apparaîtra ici.
      </EmptyState>
    );
  const count = (k: string) => rows.filter((r) => r.verdict.kind === k).length;
  const todo = rows.filter((r) => !r.todayDone).length;
  return (
    <section className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi
          label="En vente"
          value={rows.length}
          hint={
            todo
              ? `${todo} sans relevé aujourd’hui`
              : "toutes relevées aujourd’hui"
          }
        />
        <Kpi
          label="Des gens hésitent"
          value={count("hesitent")}
          hint="favoris sans vente"
        />
        <Kpi
          label="Vues pas aimées"
          value={count("pas_aimee")}
          hint="photo 1 ou prix"
        />
        <Kpi
          label="Peu vues"
          value={count("peu_vue")}
          hint="titre, catégorie, photo"
        />
      </div>
      <StatsSheet rows={rows} />
    </section>
  );
}

async function Report({
  searchParams,
}: {
  searchParams: PageProps<"/performance">["searchParams"];
}) {
  const by = (await searchParams).par === "marque" ? "brand" : "category";
  const [report, nowMs] = await Promise.all([listSalesReport(), now()]);
  if (!report) return null;
  const groups = groupStats(report.sold, report.stock, by);
  const ages = stockAges(report.onSale, nowMs);
  const revenue = report.sold.reduce((s, r) => s + r.saleCents, 0);
  const known = report.sold.filter((r) => r.purchaseCents != null);
  const profit = known.reduce(
    (s, r) => s + r.saleCents - (r.purchaseCents ?? 0),
    0,
  );
  const stockCost = report.stock.reduce(
    (s, r) => s + (r.purchaseCents ?? 0),
    0,
  );
  const delays = report.sold
    .filter((r) => r.listedAt)
    .map((r) => (Date.parse(r.soldAt) - Date.parse(r.listedAt!)) / 86_400_000);
  const avgDelay = delays.length
    ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length)
    : null;
  const tab = (on: boolean) =>
    cn(
      "rounded-md border px-3 py-1.5 text-[13px] font-[550] no-underline transition-colors",
      on
        ? "border-ink bg-ink text-white"
        : "border-line-strong bg-surface text-muted hover:bg-sunken",
    );

  const noCost = report.stock.filter((r) => r.purchaseCents == null).length;
  const stockHint = noCost
    ? `${report.stock.length} article(s) non vendus, dont ${noCost} sans prix d’achat`
    : `${report.stock.length} article(s) non vendus`;

  if (report.sold.length === 0)
    return (
      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-[17px] font-[650] tracking-[-0.01em]">
          Ce qui se vend
        </h2>
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
          <Card className="justify-center">
            <p className="m-0 text-sm font-[550]">
              Pas encore de vente notée dans Vendia.
            </p>
            <p className="m-0 mt-1 text-sm text-muted">
              Dès que tu cliques « Marquer vendu » sur une fiche, tu verras ici
              ton bénéfice, le temps pour vendre, et quelles catégories et
              marques rapportent le plus.
            </p>
          </Card>
          <Kpi
            label="Argent dans le stock"
            value={formatCents(stockCost, { round: true })}
            hint={stockHint}
          />
        </div>
        {noCost ? (
          <p className="m-0 text-xs text-subtle">
            Pour un bénéfice juste, ajoute les prix d’achat manquants en une
            fois avec{" "}
            <Link href="/articles/en-lot" className="text-pin">
              Modifier plusieurs
            </Link>{" "}
            (un prix pour chacun, ou le total d’un lot réparti).
          </p>
        ) : null}
      </section>
    );

  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 text-[17px] font-[650] tracking-[-0.01em]">
        Ce qui se vend
      </h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi
          label="Ventes"
          value={report.sold.length}
          hint={formatCents(revenue, { round: true }) + " encaissés"}
        />
        <Kpi
          dark
          label="Bénéfice"
          value={formatCents(profit, { round: true })}
          hint={
            known.length < report.sold.length
              ? `${report.sold.length - known.length} vente(s) sans prix d’achat`
              : "ventes moins prix d’achat"
          }
        />
        <Kpi
          label="Temps moyen de vente"
          value={avgDelay != null ? `${avgDelay} j` : "—"}
          hint="de « en vente » à « vendu »"
        />
        <Kpi
          label="Argent dans le stock"
          value={formatCents(stockCost, { round: true })}
          hint={stockHint}
        />
      </div>

      <Card>
        <CardTitle
          aside={
            <span className="flex gap-1.5">
              <Link
                href="/performance"
                scroll={false}
                className={tab(by === "category")}
              >
                Par catégorie
              </Link>
              <Link
                href="/performance?par=marque"
                scroll={false}
                className={tab(by === "brand")}
              >
                Par marque
              </Link>
            </span>
          }
        >
          Rentabilité
        </CardTitle>
        {groups.length === 0 ? (
          <p className="m-0 text-sm text-subtle">
            Rien à montrer pour l’instant.
          </p>
        ) : (
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs text-subtle">
                  <th className="px-1 py-2 font-[550]">
                    {by === "brand" ? "Marque" : "Catégorie"}
                  </th>
                  <th className="px-1 py-2 text-right font-[550]">Vendus</th>
                  <th className="px-1 py-2 text-right font-[550]">En stock</th>
                  <th className="px-1 py-2 text-right font-[550]">
                    Taux de vente
                  </th>
                  <th className="px-1 py-2 text-right font-[550]">Encaissé</th>
                  <th className="px-1 py-2 text-right font-[550]">Bénéfice</th>
                  <th className="px-1 py-2 text-right font-[550]">Vendu en</th>
                </tr>
              </thead>
              <tbody>
                {groups.slice(0, 40).map((g) => (
                  <tr key={g.name} className="border-t border-line">
                    <td className="max-w-[220px] truncate px-1 py-2 font-[550]">
                      {g.name}
                    </td>
                    <td className="px-1 py-2 text-right tabular-nums">
                      {g.sold}
                    </td>
                    <td className="px-1 py-2 text-right tabular-nums">
                      {g.inStock}
                    </td>
                    <td className="px-1 py-2 text-right tabular-nums">
                      {g.sold + g.inStock ? `${g.sellThrough} %` : "—"}
                    </td>
                    <td className="px-1 py-2 text-right tabular-nums">
                      {formatCents(g.revenueCents, { round: true })}
                    </td>
                    <td
                      className={cn(
                        "px-1 py-2 text-right tabular-nums font-[550]",
                        g.profitCents < 0 && "text-[#a1281b]",
                      )}
                    >
                      {formatCents(g.profitCents, { round: true })}
                      {g.unknownCost ? (
                        <span className="text-xs font-normal text-subtle">
                          {" "}
                          *
                        </span>
                      ) : null}
                    </td>
                    <td className="px-1 py-2 text-right tabular-nums">
                      {g.avgDaysToSell != null ? `${g.avgDaysToSell} j` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {groups.some((g) => g.unknownCost) ? (
              <p className="m-0 mt-2 px-1 text-xs text-subtle">
                * certaines ventes n’ont pas de prix d’achat : le bénéfice est
                incomplet.
              </p>
            ) : null}
          </div>
        )}
      </Card>

      {report.onSale.length === 0 ? null : (
        <Card>
          <CardTitle aside="argent bloqué selon le temps passé en vente">
            Âge des annonces en vente
          </CardTitle>
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
            {ages.map((a, i) => (
              <li
                key={a.label}
                className={cn(
                  "flex flex-col gap-1 rounded-md border px-3 py-2.5",
                  i === 3 && a.count
                    ? "border-[#f3d6a6] bg-[#fdf5e6]"
                    : "border-line",
                )}
              >
                <span className="text-xs text-subtle">{a.label}</span>
                <span className="text-lg font-[650] tabular-nums">
                  {a.count}
                </span>
                <span className="text-xs text-subtle">
                  {formatCents(a.costCents, { round: true })} d’achat
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
