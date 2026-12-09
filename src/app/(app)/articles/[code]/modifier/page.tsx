import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getItemByCode } from "@/lib/data/queries";
import { formatCentsInput } from "@/lib/money";
import { ItemForm } from "../../item-form";

export const metadata = { title: "Modifier l’article" };

export default function EditItemPage({ params }: PageProps<"/articles/[code]/modifier">) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px]" />}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/articles/[code]/modifier">["params"] }) {
  const { code } = await params;
  const data = await getItemByCode(decodeURIComponent(code));
  if (data === null) return <EmptyState title="Base de données non branchée">La fiche sera modifiable dès que Supabase sera configuré.</EmptyState>;
  if (!data.item) notFound();
  const { item, measures, defects } = data;
  return (
    <>
      <PageHeader title={`Modifier ${item.code}`} description={item.title ?? undefined} />
      <ItemForm
        initial={{
          itemId: item.id,
          code: item.code,
          title: item.title,
          categoryKey: item.categories?.key ?? null,
          size: item.size_label,
          brand: item.brands?.name,
          color: item.color,
          material: item.material,
          condition: item.condition,
          storageLocation: item.storage_location,
          purchasePrice: formatCentsInput(item.purchase_price_cents),
          price: formatCentsInput(item.current_price_cents),
          notes: item.notes,
          defects,
          measures: Object.fromEntries(measures.map((m) => [m.key, m.valueCm])),
        }}
      />
    </>
  );
}
