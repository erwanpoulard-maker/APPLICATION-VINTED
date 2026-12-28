import { Suspense } from "react";
import { listBrands, listItems, listItemsAwaitingPhotos } from "@/lib/data/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ImportWorkspace } from "./import-workspace";
import { ImportShop } from "./import-shop";

export const metadata = { title: "Importer des photos" };

export default function ImportPage() {
  return (
    <>
      <Suspense fallback={null}>
        <ImportShop />
      </Suspense>
      <Suspense fallback={<div className="rv-seance rv-plein" aria-hidden="true" />}>
        <Workspace />
      </Suspense>
    </>
  );
}

async function Workspace() {
  const [awaiting, brands, items] = await Promise.all([listItemsAwaitingPhotos(), listBrands(), listItems()]);
  // Articles encore en stock : on peut leur ajouter une photo oubliée.
  const inStock = new Set(["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"]);
  const existing = (items ?? []).filter((i) => inStock.has(i.status)).map(({ id, code, numero, title }) => ({ id, code, numero, title }));
  const decor = (items ?? []).flatMap((i) => (i.cutUrl ?? i.photoUrl ? [{ src: (i.cutUrl ?? i.photoUrl)!, entiere: !i.cutUrl }] : [])).slice(-7);
  return <ImportWorkspace decor={decor} awaiting={awaiting} existing={existing} brands={brands} connected={isSupabaseConfigured} />;
}
