import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { currentMonth, monthName, monthPlan, MONTH_NAMES, nextSellMonth, SEASON_GROUPS, seasonGroupFor, type SeasonGroup } from "@/lib/advice/seasons";
import { getStockForSeasons, type SeasonStockRow } from "@/lib/data/advice";

export const metadata = { title: "Calendrier des saisons" };

const SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export default function SeasonsPage() {
  return (
    <>
      <PageHeader
        title="Calendrier des saisons"
        description="Quoi acheter et quoi publier selon le mois. Règle de base : acheter 1 à 2 mois avant la saison de vente."
        actions={<ButtonLink href="/conseils">Tous les conseils</ButtonLink>}
      />
      <Suspense fallback={<Skeleton className="h-[520px]" />}>
        <Seasons />
      </Suspense>
    </>
  );
}

async function Seasons() {
  await connection();
  const month = currentMonth();
  const next = (month % 12) + 1;
  const stock = await getStockForSeasons();

  return (
    <>
      <div className="rv-bord rv-mois">
        <MonthCard month={month} stock={stock} current />
        <MonthCard month={next} stock={null} />
      </div>

      <section>
        <h2 className="rv-h2">Toute l’année</h2>
        <p className="rv-soush flex flex-wrap gap-x-6 gap-y-2">
          <span className="flex items-center gap-2">
            <i className="size-5 bg-pin" /> forte demande, à publier
          </span>
          <span className="flex items-center gap-2">
            <i className="size-5 bg-ciel" /> période d’achat
          </span>
          <span className="flex items-center gap-2">
            <i className="size-5 bg-placeholder" /> se vend aussi
          </span>
        </p>
        <div className="md:overflow-x-auto">
          <table className="rv-annee">
            <thead>
              <tr>
                <th />
                {MONTH_NAMES.map((m, i) => (
                  <th key={m} scope="col" data-ici={i + 1 === month || undefined}>
                    <span className="hidden md:inline">{SHORT[i]}</span>
                    <span className="md:hidden" aria-hidden="true">
                      {SHORT[i][0].toUpperCase()}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SEASON_GROUPS.map((g) => (
                <tr key={g.key}>
                  <th scope="row">{g.label}</th>
                  {MONTH_NAMES.map((m, i) => {
                    const sell = g.sell.includes(i + 1);
                    const buy = g.buy.includes(i + 1);
                    return (
                      <td
                        key={m}
                        data-ici={i + 1 === month || undefined}
                        title={`${g.label}, ${m} : ${sell ? "à publier" : buy ? "à acheter" : g.allYear ? "se vend aussi" : "calme"}`}
                      >
                        <i className={cn(sell ? "bg-pin" : buy ? "bg-ciel" : g.allYear ? "bg-placeholder" : "bg-sunken")} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="m-0 max-w-[60em] text-sm text-subtle">
        Ce calendrier est une estimation : il reprend les tendances observées par les revendeurs (vos guides et des calendriers publiés
        par des sites de revendeurs en 2026), pas des chiffres officiels de Vinted. Il change selon la météo, la région et les modes.
        Vos propres ventes restent le meilleur repère. Pour écouler du stock hors saison, voir{" "}
        <Link href="/conseils/grade-b" className="rv-lien">vendre au lieu de stocker</Link>.
      </p>
    </>
  );
}

function stockCount(stock: SeasonStockRow[], group: SeasonGroup) {
  const rows = stock.filter((r) => seasonGroupFor(r)?.key === group.key);
  return { offline: rows.filter((r) => r.offline).length, online: rows.filter((r) => !r.offline).length };
}

function MonthCard({ month, stock, current = false }: { month: number; stock: SeasonStockRow[] | null; current?: boolean }) {
  const plan = monthPlan(month);
  const name = monthName(month);
  return (
    <section data-ici={current || undefined}>
      <p>{current ? "Ce mois-ci" : "Le mois prochain"}</p>
      <h2>{name}</h2>
      <p className="rv-note">{plan.note}</p>
      <div className="rv-deux">
        <div>
          <h3>À publier</h3>
          <ul>
            {plan.publish.map((g) => {
              const c = stock ? stockCount(stock, g) : null;
              return (
                <li key={g.key}>
                  <b>{g.label}</b>
                  <span>{g.examples}</span>
                  {c && c.offline > 0 ? <mark>{c.offline} dans votre stock, pas encore en ligne</mark> : null}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3>À acheter</h3>
          {plan.buy.length ? (
            <ul>
              {plan.buy.map((g) => (
                <li key={g.key}>
                  <b>{g.label}</b>
                  <span>pour {monthName(nextSellMonth(g, month) ?? month)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Rien de particulier.</p>
          )}
        </div>
      </div>
    </section>
  );
}
