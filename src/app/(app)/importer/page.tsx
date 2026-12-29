import { Suspense } from "react";
import { lesNumeros } from "@/lib/data/numeros";
import { listBrands, listItems } from "@/lib/data/queries";
import { jourCourant } from "@/lib/revers/jours";
import { pieceDe } from "@/lib/revers/piece";
import { ImportShop } from "./import-shop";
import { Importer } from "./importer";

export const metadata = { title: "Importer des photos" };

export default function ImportPage() {
  return (
    <>
      <Suspense fallback={null}>
        <ImportShop />
      </Suspense>
      <Suspense fallback={<Attente />}>
        <Seance />
      </Suspense>
    </>
  );
}

function Attente() {
  return (
    <div className="rv-plein rv-import">
      <header className="rv-tete">
        <h1>Importer des photos</h1>
      </header>
    </div>
  );
}

async function Seance() {
  const [rows, marques, numeros] = await Promise.all([listItems(), listBrands(), lesNumeros()]);
  return <Importer pieces={(rows ?? []).map(pieceDe)} marques={marques} numerote={numeros.pret} aujourdhui={jourCourant()} />;
}
