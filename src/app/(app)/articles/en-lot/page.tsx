import { Suspense } from "react";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listBrands, listItems } from "@/lib/data/queries";
import { BulkEditor } from "./bulk-editor";

export const metadata = { title: "Modifier plusieurs articles" };

export default function BulkPage() {
  return (
    <>
      <PageHeader
        title="Modifier plusieurs articles"
        description="Coche les articles, choisis ce qui change (prix, bac, état, marque, prix d’achat), valide : tout change d’un coup dans Vendia. Sur Vinted, c’est toi qui reportes les nouveaux prix."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Editor />
      </Suspense>
    </>
  );
}

async function Editor() {
  const [items, brands] = await Promise.all([listItems(), listBrands()]);
  if (items === null) return <EmptyState title="Base de données non branchée" />;
  const active = items.filter((i) => !["vendu", "expedie", "termine", "retire"].includes(i.status));
  if (!active.length) return <EmptyState title="Aucun article en stock" />;
  return (
    <BulkEditor
      brands={brands}
      items={active.map((i) => ({
        id: i.id,
        code: i.code,
        title: i.title,
        status: i.status,
        brand: i.brand,
        category: i.category,
        size: i.size_label,
        storage: i.storage_location,
        priceCents: i.current_price_cents,
        thumbUrl: i.thumbUrl,
      }))}
    />
  );
}
