import { Suspense } from "react";
import Link from "next/link";
import { AllShopsMoney } from "@/components/shops/all-shops-money";
import { Chiffres } from "@/components/ui/chiffres";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { Trait } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { monthName } from "@/lib/advice/seasons";
import { listSales, misesEnLigne } from "@/lib/data/books";
import { listItems } from "@/lib/data/queries";
import { monthKey, totalsByMonth } from "@/lib/domain/books";
import { formatCents } from "@/lib/money";
import { direDepuis, direJour, jourCourant, jourDe, minuitA, moisVoisin } from "@/lib/revers/jours";
import { etiquette, pieceDe } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { Registre, type LigneArgent } from "./registre";

export const metadata = { title: "Argent" };

export default function ArgentPage({ searchParams }: PageProps<"/argent">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Argent" />
          <Skeleton className="h-24" />
          <Skeleton className="h-96" />
        </>
      }
    >
      <Argent searchParams={searchParams} />
    </Suspense>
  );
}

const nom = (mois: string) => monthName(Number(mois.slice(5)));

async function Argent({ searchParams }: { searchParams: PageProps<"/argent">["searchParams"] }) {
  const [{ mois: demande }, rows, enLigne] = await Promise.all([searchParams, listItems(), misesEnLigne()]);
  if (!rows) return <EmptyState title="Base de données non branchée" />;
  const aujourdhui = jourCourant();
  const ceMois = aujourdhui.slice(0, 7);
  const mois = typeof demande === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(demande) && demande < ceMois ? demande : ceMois;
  const ventes = ((await listSales(Number(mois.slice(0, 4))))?.rows ?? []).filter((v) => monthKey(v.soldAt) === mois);
  const total = totalsByMonth(ventes)[0];

  const pieces = rows.map(pieceDe);
  const stock = pieces.filter((p) => p.etape !== "vendu");
  const sansAchat = stock.filter((p) => p.achat == null).length;
  const enVente: LigneArgent[] = stock
    .filter((p) => p.etape === "vente")
    .map((p) => ({ p, depuis: enLigne.get(p.id) ?? "" }))
    .sort((a, b) => b.depuis.localeCompare(a.depuis))
    .map(({ p, depuis }) => ({ ...ligne(p), etat: etiquette(p), quand: depuis ? direDepuis(jourDe(depuis), aujourdhui) : "" }));
  const vendus: LigneArgent[] = ventes.map((v) => ({
    id: v.itemId ?? v.code,
    code: v.code,
    numero: v.numero ?? null,
    titre: v.title ?? "Sans titre",
    taille: null,
    prix: v.amountCents,
    achat: v.purchaseCents,
    etape: "vendu",
    img: null,
    etat: "Vendu",
    quand: direJour(jourDe(v.soldAt), aujourdhui),
  }));
  const rond = (cents: number) => formatCents(cents, { round: true });
  const an = mois.slice(0, 4) === ceMois.slice(0, 4) ? "" : ` ${mois.slice(0, 4)}`;

  return (
    <>
      <PageHeader
        title="Argent"
        actions={
          <nav aria-label="Changer de mois" className="rv-pas">
            <Link href={`/argent?mois=${moisVoisin(mois, -1)}`} aria-label={`Mois d’avant, ${nom(moisVoisin(mois, -1))}`}>
              <Trait name="gauche" size={20} />
            </Link>
            <b>
              {nom(mois)} {mois.slice(0, 4)}
            </b>
            {mois < ceMois ? (
              <Link href={`/argent?mois=${moisVoisin(mois, 1)}`} aria-label={`Mois d’après, ${nom(moisVoisin(mois, 1))}`}>
                <Trait name="droite" size={20} />
              </Link>
            ) : null}
          </nav>
        }
      />
      <Chiffres
        liste={[
          { nom: `Encaissé en ${nom(mois)}${an}`, valeur: rond(total?.revenue ?? 0), note: ventes.length ? plural(ventes.length, "vente(s)") : "aucune vente" },
          { nom: "Bénéfice", valeur: rond(total?.profit ?? 0), note: total?.missingPurchase ? `sans compter ${plural(total.missingPurchase, "vente(s)")} au prix d’achat inconnu` : null },
          { nom: "En vente maintenant", valeur: rond(enVente.reduce((s, l) => s + (l.prix ?? 0), 0)), note: plural(enVente.length, "article(s)") },
          { nom: "Achats encore en stock", valeur: rond(stock.reduce((s, p) => s + (p.achat ?? 0), 0)), note: sansAchat ? `${plural(sansAchat, "article(s)")} sans prix d’achat` : null },
        ]}
      />
      <AllShopsMoney period={`en ${nom(mois)}${an}`} from={minuitA(`${mois}-01`)} to={minuitA(`${moisVoisin(mois, 1)}-01`)} />
      <Registre enVente={enVente} vendus={vendus} mois={`${nom(mois)}${an}`} />
      <p className="m-0">
        <Link href="/recettes" className="rv-lien">
          Le livre des recettes, à télécharger pour Excel
        </Link>
      </p>
    </>
  );
}

const ligne = ({ id, code, numero, titre, taille, prix, achat, etape, img }: ReturnType<typeof pieceDe>) => ({ id, code, numero, titre, taille, prix, achat, etape, img });
