import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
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
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <MonthCard month={month} stock={stock} current />
        <MonthCard month={next} stock={null} />
      </div>

      <Card>
        <CardTitle aside="vert plein : forte demande, à publier · contour : période d’achat">Toute l’année</CardTitle>
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[760px] table-fixed border-separate border-spacing-[3px] text-[13px]">
            <thead>
              <tr>
                <th className="w-[190px]" />
                {MONTH_NAMES.map((m, i) => (
                  <th
                    key={m}
                    scope="col"
                    className={cn("pb-1 text-center font-[550] text-subtle", i + 1 === month && "text-pin")}
                  >
                    {SHORT[i]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SEASON_GROUPS.map((g) => (
                <tr key={g.key}>
                  <th scope="row" className="pr-2 text-left font-[550]">
                    {g.label}
                  </th>
                  {MONTH_NAMES.map((m, i) => {
                    const sell = g.sell.includes(i + 1);
                    const buy = g.buy.includes(i + 1);
                    return (
                      <td
                        key={m}
                        title={`${g.label}, ${m} : ${sell ? "à publier" : buy ? "à acheter" : g.allYear ? "se vend aussi" : "calme"}`}
                        className={cn(
                          "h-7 rounded-[5px]",
                          sell ? "bg-pin" : buy ? "border-[1.5px] border-pin bg-pin-soft" : g.allYear ? "bg-pin-soft" : "bg-sunken",
                          i + 1 === month && "outline outline-2 outline-offset-1 outline-ink/40",
                        )}
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="m-0 max-w-3xl text-xs leading-relaxed text-subtle">
        Ce calendrier est une estimation : il reprend les tendances observées par les revendeurs (vos guides et des calendriers publiés
        par des sites de revendeurs en 2026), pas des chiffres officiels de Vinted. Il change selon la météo, la région et les modes.
        Vos propres ventes restent le meilleur repère. Pour écouler du stock hors saison, voir{" "}
        <Link href="/conseils/grade-b">vendre au lieu de stocker</Link>.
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
    <Card className={cn("gap-3", current && "border-pin/40")}>
      <CardTitle aside={current ? "ce mois-ci" : "le mois prochain"}>
        <span className="inline-block first-letter:uppercase">{name}</span>
      </CardTitle>
      <p className="m-0 text-sm text-muted">{plan.note}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold">À publier</span>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {plan.publish.map((g) => {
              const c = stock ? stockCount(stock, g) : null;
              return (
                <li key={g.key}>
                  <span className="font-[550]">{g.label}</span>
                  <span className="text-subtle"> · {g.examples}</span>
                  {c && c.offline > 0 ? (
                    <span className="mt-0.5 block text-xs font-[550] text-pin">
                      {c.offline} dans votre stock pas encore en ligne
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold">À acheter</span>
          {plan.buy.length ? (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
              {plan.buy.map((g) => (
                <li key={g.key}>
                  <span className="font-[550]">{g.label}</span>
                  <span className="text-subtle"> · pour {monthName(nextSellMonth(g, month) ?? month)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-sm text-subtle">Rien de particulier.</p>
          )}
        </div>
      </div>
    </Card>
  );
}
