import { Suspense } from "react";
import Link from "next/link";
import { ARevoir } from "@/components/home/a-revoir";
import { Astuce } from "@/components/home/astuce";
import { Bienvenue } from "@/components/home/bienvenue";
import { DerniereSeance } from "@/components/home/derniere-seance";
import { DernieresVentes } from "@/components/home/dernieres-ventes";
import { Etapes } from "@/components/home/etapes";
import { ShopsOverview } from "@/components/home/shops-overview";
import { getAcces } from "@/lib/acces/acces";
import { monthName } from "@/lib/advice/seasons";
import { dernieresVentes } from "@/lib/data/books";
import { annoncesARevoir } from "@/lib/data/publishing";
import { chiffresDuMois, listItems } from "@/lib/data/queries";
import { jourCourant, parJour } from "@/lib/revers/jours";
import { pieceDe } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";

export const metadata = { title: "Accueil" };

export default function HomePage() {
  return (
    <Suspense fallback={<Attente />}>
      <Home />
    </Suspense>
  );
}

function Attente() {
  return (
    <div className="flex flex-col gap-9" aria-hidden="true">
      <div className="h-12 w-72 bg-sunken" />
      <div className="h-32 bg-sunken" />
      <div className="h-80 bg-sunken" />
    </div>
  );
}

async function Home() {
  const rows = await listItems();
  const aujourdhui = jourCourant();
  const [mois, ventes, revoir, { interne }] = await Promise.all([chiffresDuMois(aujourdhui.slice(0, 7)), dernieresVentes(5), annoncesARevoir(), getAcces()]);
  const pieces = (rows ?? []).map(pieceDe);
  const stock = pieces.filter((p) => p.etape !== "vendu");
  const photosSansArticle = mois?.photosSansArticle ?? 0;

  // Premier passage : rien dans Vendia. Une seule chose à montrer, par où commencer.
  if (!stock.length)
    return (
      <>
        <Bienvenue photosToSort={photosSansArticle} />
        <Shops />
      </>
    );

  return (
    <>
      <header className="flex flex-col gap-5">
        <h1 className="rv-titre">{plural(stock.length, "article(s)")} en stock</h1>
        <Etapes interne={interne} stock={stock} vendus={mois?.ventes ?? 0} encaisse={mois?.encaisse ?? 0} mois={monthName(Number(aujourdhui.slice(5, 7)))} />
      </header>
      {photosSansArticle ? (
        <p className="rv-mot">
          <b>{plural(photosSansArticle, "photo(s)")}</b> sans article.{" "}
          <Link href="/regroupement" className="rv-lien">
            Les ranger
          </Link>
        </p>
      ) : null}
      <div className="rv-colonnes">
        <DerniereSeance {...parJour(stock)[0]} aujourdhui={aujourdhui} />
        <div className="flex min-w-0 flex-col gap-11">
          <DernieresVentes interne={interne} ventes={ventes} aujourdhui={aujourdhui} />
          <ARevoir annonces={revoir} />
        </div>
      </div>
      <Shops />
      {interne ? <Astuce jour={aujourdhui} /> : null}
    </>
  );
}

function Shops() {
  return (
    <Suspense fallback={null}>
      <ShopsOverview />
    </Suspense>
  );
}
