import { Suspense } from "react";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listBrands, listItems } from "@/lib/data/queries";
import { lireCodes } from "../vue";
import { BulkEditor } from "./bulk-editor";

export const metadata = { title: "Modifier plusieurs articles" };

export default function BulkPage({ searchParams }: PageProps<"/articles/en-lot">) {
  return (
    <>
      <PageHeader
        title="Modifier plusieurs articles"
        description="Choisissez ce qui change, cochez les articles, validez : tout change d’un coup dans Vendia. Sur Vinted, vous reportez vous-même les nouveaux prix."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Editor searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Editor({ searchParams }: { searchParams: PageProps<"/articles/en-lot">["searchParams"] }) {
  const [items, brands, q] = await Promise.all([listItems(), listBrands(), searchParams]);
  const choisis = new Set(lireCodes(q.d));
  if (items === null) return <EmptyState title="Base de données non branchée" />;
  const active = items.filter((i) => !["vendu", "expedie", "termine", "retire"].includes(i.status));
  if (!active.length) return <EmptyState title="Aucun article en stock" />;
  return (
    <BulkEditor
      brands={brands}
      choisis={(items ?? []).filter((i) => choisis.has(i.code)).map((i) => i.id)}
      items={active.map((i) => ({
        id: i.id,
        numero: i.numero,
        title: i.title,
        status: i.status,
        brand: i.brand,
        category: i.category,
        size: i.size_label,
        priceCents: i.current_price_cents,
        thumbUrl: i.thumbUrl,
      }))}
    />
  );
}
