import { plural } from "@/lib/text/plural";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Card, Kpi } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button";
import { listPurchases, listSales } from "@/lib/data/books";
import { DAC7, dac7Progress, dayKey, monthKey, totalsByMonth } from "@/lib/domain/books";
import { formatCents } from "@/lib/money";
import { BuyerCell } from "./buyer-cell";

export const metadata = { title: "Livre des recettes" };

const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" });

export default function BooksPage({ searchParams }: PageProps<"/recettes">) {
  return (
    <>
      <PageHeader
        title="Livre des recettes"
        description="Chaque vente notée « Vendu » dans Pli, dans l’ordre, avec l’acheteur et le mode de règlement. Exportable pour Excel, avec le registre des achats."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Books searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Books({ searchParams }: { searchParams: PageProps<"/recettes">["searchParams"] }) {
  const params = await searchParams;
  const nowMs = await currentTime();
  const thisYear = Number(dayKey(nowMs).slice(0, 4));
  const year = Number(params.annee) || thisYear;
  const [sales, purchases] = await Promise.all([listSales(year), listPurchases(year)]);
  const rows = sales?.rows ?? [];
  const months = totalsByMonth(rows);
  const today = dayKey(nowMs);
  const month = today.slice(0, 7);
  const sum = (list: typeof rows) => list.reduce((s, r) => s + r.amountCents, 0);
  const todayTotal = sum(rows.filter((r) => dayKey(r.soldAt) === today));
  const monthRow = months.find((m) => m.month === month);
  const yearTotal = sum(rows);
  const purchaseTotal = purchases.reduce((s, p) => s + (p.amountCents ?? 0), 0);
  const dac7 = dac7Progress(rows);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink href={`/recettes?annee=${year - 1}`}>← {year - 1}</ButtonLink>
        <span className="px-2 text-lg font-[650] tabular-nums">{year}</span>
        {year < thisYear ? <ButtonLink href={`/recettes?annee=${year + 1}`}>{year + 1} →</ButtonLink> : null}
        <span className="ml-auto flex gap-2">
          <a href={`/recettes/export?annee=${year}`} className="inline-flex h-[38px] items-center rounded-md bg-pin px-3.5 text-sm font-[550] text-white no-underline hover:bg-pin-hover">
            Télécharger le livre des recettes
          </a>
          <a href={`/recettes/export?annee=${year}&type=achats`} className="inline-flex h-[38px] items-center rounded-md border border-line-strong bg-surface px-3.5 text-sm font-[550] text-ink no-underline hover:bg-sunken">
            Registre des achats
          </a>
        </span>
      </div>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        {year === thisYear ? <Kpi label="Aujourd’hui" value={formatCents(todayTotal, { round: true })} hint={`${plural(rows.filter((r) => dayKey(r.soldAt) === today).length, "vente(s)")}`} /> : null}
        {year === thisYear ? (
          <Kpi
            label="Ce mois-ci"
            value={formatCents(monthRow?.revenue ?? 0, { round: true })}
            hint={monthRow ? `bénéfice ${formatCents(monthRow.profit, { round: true })}${monthRow.missingPurchase ? ` (${monthRow.missingPurchase} sans prix d’achat)` : ""}` : "aucune vente"}
          />
        ) : null}
        <Kpi dark label={`Chiffre d’affaires ${year}`} value={formatCents(yearTotal, { round: true })} hint={`${plural(rows.length, "vente(s)")} · achats ${formatCents(purchaseTotal, { round: true })}`} />
        <Kpi
          label="Seuil DAC7"
          value={`${dac7.count} / ${DAC7.sales} ventes`}
          hint={dac7.reached ? "atteint : Vinted transmet vos ventes au fisc" : `ou ${formatCents(DAC7.amountCents, { round: true })} : ${formatCents(dac7.amount, { round: true })} cette année`}
        />
      </section>

      {months.length === 0 ? (
        <Card>
          <p className="m-0 text-sm text-subtle">Aucune vente en {year}. Une vente s’ajoute ici quand vous cliquez « Vendu » sur un article.</p>
        </Card>
      ) : (
        months.map((m) => {
          const list = rows.filter((r) => monthKey(r.soldAt) === m.month);
          return (
            <Card key={m.month}>
              <details open={m.month === month || months[0].month === m.month}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-3 text-[15px] font-semibold">
                  <span className="first-letter:uppercase">{monthFmt.format(new Date(`${m.month}-15T12:00:00Z`))}</span>
                  <span className="text-sm font-normal text-subtle">
                    {plural(m.count, "vente(s)")} · {formatCents(m.revenue)} · bénéfice {formatCents(m.profit)}
                  </span>
                </summary>
                <table className="mt-3 w-full border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-xs text-subtle">
                      <th className="py-1 font-[550]">Date</th>
                      <th className="py-1 font-[550]">N°</th>
                      <th className="py-1 font-[550]">Article</th>
                      <th className="py-1 font-[550]">Acheteur</th>
                      <th className="py-1 font-[550]">Règlement</th>
                      <th className="py-1 text-right font-[550]">Montant</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={`${r.code}-${r.soldAt}`} className="border-t border-line">
                        <td className="py-1.5 tabular-nums">{dateFmt.format(new Date(r.soldAt))}</td>
                        <td className="py-1.5 font-mono text-xs">
                          <Link href={`/articles/${r.code}`}>{r.code}</Link>
                        </td>
                        <td className="max-w-[260px] truncate py-1.5">{r.title}</td>
                        <td className="py-1.5">
                          <BuyerCell code={r.code} buyer={r.buyer} payment={r.payment} editable={!!sales?.withBuyer} />
                        </td>
                        <td className="py-1.5 text-subtle">{r.payment}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatCents(r.amountCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </Card>
          );
        })
      )}

      <p className="m-0 text-xs text-subtle">
        En micro-entreprise d’achat-revente, le livre des recettes et le registre des achats sont obligatoires : date, référence, client, montant, mode de règlement.
        Pli les tient à partir de ce que vous notez ; vérifiez-les avant de les utiliser. C’est une aide, pas un conseil fiscal : en cas de doute, voyez un comptable
        ou l’URSSAF. {!sales?.withBuyer ? "Pour noter le nom des acheteurs, passez d’abord ajout-argent.sql dans Supabase." : null}
      </p>
    </div>
  );
}

/** Heure du calcul (la page est rendue à chaque visite). */
async function currentTime(): Promise<number> {
  await connection();
  return Date.now();
}
