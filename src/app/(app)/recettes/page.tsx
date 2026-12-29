import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { AllShopsMoney } from "@/components/shops/all-shops-money";
import { Chiffres } from "@/components/ui/chiffres";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { Trait } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listPurchases, listSales } from "@/lib/data/books";
import { DAC7, dac7Progress, monthKey, totalsByMonth } from "@/lib/domain/books";
import { formatCents } from "@/lib/money";
import { jourCourant, minuitA } from "@/lib/revers/jours";
import { plural } from "@/lib/text/plural";
import { BuyerCell } from "./buyer-cell";

export const metadata = { title: "Livre des recettes" };

const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const direMois = (mois: string) => {
  const t = monthFmt.format(new Date(`${mois}-15T12:00:00Z`));
  return t[0].toUpperCase() + t.slice(1);
};
const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" });
const rond = (cents: number) => formatCents(cents, { round: true });

export default function BooksPage({ searchParams }: PageProps<"/recettes">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Livre des recettes" />
          <Skeleton className="h-96" />
        </>
      }
    >
      <Books searchParams={searchParams} />
    </Suspense>
  );
}

async function Books({ searchParams }: { searchParams: PageProps<"/recettes">["searchParams"] }) {
  const { annee } = await searchParams;
  await connection(); // la date du jour se lit à la visite, jamais à la construction du site
  const thisYear = Number(jourCourant().slice(0, 4));
  const year = Math.min(Number(annee) || thisYear, thisYear);
  const [sales, purchases] = await Promise.all([listSales(year), listPurchases(year)]);
  const rows = sales?.rows ?? [];
  const months = totalsByMonth(rows);
  const sansAchat = months.reduce((s, m) => s + m.missingPurchase, 0);
  const dac7 = dac7Progress(rows);
  const part = Math.min(1, Math.max(dac7.count / DAC7.sales, dac7.amount / DAC7.amountCents));

  return (
    <>
      <PageHeader
        title="Livre des recettes"
        actions={
          <nav aria-label="Changer d’année" className="rv-pas">
            <Link href={`/recettes?annee=${year - 1}`} aria-label={`Année ${year - 1}`}>
              <Trait name="gauche" size={20} />
            </Link>
            <b>{year}</b>
            {year < thisYear ? (
              <Link href={`/recettes?annee=${year + 1}`} aria-label={`Année ${year + 1}`}>
                <Trait name="droite" size={20} />
              </Link>
            ) : null}
          </nav>
        }
      />
      <Chiffres
        liste={[
          { nom: `Ventes ${year}`, valeur: rond(dac7.amount), note: rows.length ? plural(rows.length, "vente(s)") : "aucune vente" },
          { nom: "Bénéfice", valeur: rond(months.reduce((s, m) => s + m.profit, 0)), note: sansAchat ? `sans compter ${plural(sansAchat, "vente(s)")} au prix d’achat inconnu` : null },
          { nom: "Achats notés", valeur: rond(purchases.reduce((s, p) => s + (p.amountCents ?? 0), 0)), note: plural(purchases.length, "achat(s)") },
        ]}
      />
      <div className="rv-suivre">
        <a href={`/recettes/export?annee=${year}`} className="rv-btn rv-k rv-revers">
          Télécharger pour Excel
        </a>
        <a href={`/recettes/export?annee=${year}&type=achats`} className="rv-lien">
          Registre des achats
        </a>
      </div>

      <AllShopsMoney period={`année ${year}`} from={minuitA(`${year}-01-01`)} to={minuitA(`${year + 1}-01-01`)} />

      {rows.length === 0 ? (
        <EmptyState title={`Aucune vente en ${year}`}>Une vente s’ajoute ici dès que vous touchez « C’est vendu » sur un article.</EmptyState>
      ) : (
        <table className="rv-registre rv-recettes">
          <thead>
            <tr>
              <th>Date</th>
              <th>N°</th>
              <th>Article</th>
              <th>Acheteur</th>
              <th>Règlement</th>
              <th className="rv-somme">Montant</th>
            </tr>
          </thead>
          {months.map((m) => (
            <tbody key={m.month}>
              <tr className="rv-jour">
                <th colSpan={6} scope="rowgroup">
                  {direMois(m.month)}{" "}
                  <span>
                    {plural(m.count, "vente(s)")}, {rond(m.revenue)}
                  </span>
                </th>
              </tr>
              {rows
                .filter((r) => monthKey(r.soldAt) === m.month)
                .map((r) => (
                  <tr key={`${r.code}-${r.soldAt}`}>
                    <td className="rv-quand rv-num">{dateFmt.format(new Date(r.soldAt))}</td>
                    <td className="rv-no rv-num">{r.numero ?? "–"}</td>
                    <td className="rv-ti">
                      <Link href={`/articles/${encodeURIComponent(r.code)}`}>{r.title ?? "Sans titre"}</Link>
                    </td>
                    <td className="rv-ac">
                      <BuyerCell code={r.code} buyer={r.buyer} payment={r.payment} editable={!!sales?.withBuyer} />
                    </td>
                    <td className="rv-st">{r.payment}</td>
                    <td className="rv-pr rv-somme rv-num">{rond(r.amountCents)}</td>
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      )}

      <section className="rv-seuil">
        <p>
          <b>Déclaration Vinted (DAC7).</b> Vinted transmet vos ventes au fisc à partir de {DAC7.sales} ventes ou {rond(DAC7.amountCents)} dans l’année.{" "}
          {dac7.reached ? `C’est atteint en ${year} :` : `En ${year}, vous en êtes à`} {plural(dac7.count, "vente(s)")} et {rond(dac7.amount)}.
        </p>
        <div className="rv-avance" aria-hidden="true">
          <i style={{ transform: `scaleX(${part})` }} />
        </div>
        <p>
          En micro-entreprise d’achat-revente, le livre des recettes et le registre des achats sont obligatoires : date, référence, client, montant, mode de règlement. Vendia les
          tient à partir de ce que vous notez ; vérifiez-les avant de les utiliser. C’est une aide, pas un conseil fiscal : en cas de doute, voyez un comptable ou l’URSSAF.
          {!sales?.withBuyer ? " Pour noter le nom des acheteurs, passez d’abord ajout-argent.sql dans Supabase." : null}
        </p>
      </section>
    </>
  );
}
