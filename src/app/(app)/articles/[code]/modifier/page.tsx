import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getItemByCode, getTextTemplates } from "@/lib/data/queries";
import { getMinMarginCents } from "@/lib/data/pricing-settings";
import { listingTexts } from "@/lib/text/item-text";
import { formatCentsInput } from "@/lib/money";
import { ItemForm } from "../../item-form";

export const metadata = { title: "Modifier l’article" };

export default function EditItemPage({ params, searchParams }: PageProps<"/articles/[code]/modifier">) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px]" />}>
      <Edit params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Edit({ params, searchParams }: Pick<PageProps<"/articles/[code]/modifier">, "params" | "searchParams">) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const retour = typeof query.retour === "string" && query.retour.startsWith("/articles") ? query.retour : undefined;
  const [data, templates, minMarginCents] = await Promise.all([getItemByCode(decodeURIComponent(code)), getTextTemplates(), getMinMarginCents()]);
  if (data === null) return <EmptyState title="Base de données non branchée">La fiche sera modifiable dès que Supabase sera configuré.</EmptyState>;
  if (!data.item) notFound();
  const { item, measures, defects } = data;
  return (
    <>
      <PageHeader title={`Modifier ${item.code}`} description={item.title ?? undefined} />
      <ItemForm
        descriptionTemplate={templates.description}
        hasPhotos={data.photos.length > 0}
        returnTo={retour}
        minMarginCents={minMarginCents}
        initial={{
          ...(() => {
            const texts = listingTexts(data, templates);
            return { description: texts.description, descriptionAuto: texts.generated ? texts.description : null };
          })(),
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
          targetPrice: formatCentsInput(item.target_price_cents),
          floorPrice: formatCentsInput(item.floor_price_cents),
          notes: item.notes,
          presentation: item.presentation,
          defects,
          measures: Object.fromEntries(measures.map((m) => [m.key, m.valueCm])),
        }}
      />
    </>
  );
}
