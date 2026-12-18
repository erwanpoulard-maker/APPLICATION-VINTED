import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/empty-state";
import { listBrands, listItems, listItemsAwaitingPhotos } from "@/lib/data/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ImportWorkspace } from "./import-workspace";
import { ImportShop } from "./import-shop";

export const metadata = { title: "Importer des photos" };

export default function ImportPage() {
  return (
    <>
      <PageHeader
        title="Importer une séance photo"
        description="Sur le PC, glissez le dossier reçu par LocalSend. Sur le téléphone, choisissez les photos dans la pellicule. Les vêtements sont reconnus sur les photos, vous vérifiez, et les articles se créent avec leurs photos. Vos originaux restent sur votre appareil, la position GPS n’est jamais conservée."
      />
      <Suspense fallback={null}>
        <ImportShop />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Workspace />
      </Suspense>
    </>
  );
}

async function Workspace() {
  const [awaiting, brands, items] = await Promise.all([listItemsAwaitingPhotos(), listBrands(), listItems()]);
  // Articles encore en stock : on peut leur ajouter une photo oubliée.
  const inStock = new Set(["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"]);
  const existing = (items ?? []).filter((i) => inStock.has(i.status)).map(({ id, code, title }) => ({ id, code, title }));
  return <ImportWorkspace awaiting={awaiting} existing={existing} brands={brands} connected={isSupabaseConfigured} />;
}
