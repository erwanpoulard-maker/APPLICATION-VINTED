import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getItemByCode, getItemNeighbours, getTextTemplates } from "@/lib/data/queries";
import { getMinMarginCents } from "@/lib/data/pricing-settings";
import { listingTexts } from "@/lib/text/item-text";
import { formatCentsInput } from "@/lib/money";
import { ItemForm } from "../../item-form";
import { PanelPhotos } from "../../_panel/panel-photos";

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
  const retour = typeof query.retour === "string" && /^\/(articles|rangement)(?=[/?]|$)/.test(query.retour) ? query.retour : undefined;
  const [data, templates, minMarginCents] = await Promise.all([getItemByCode(decodeURIComponent(code)), getTextTemplates(), getMinMarginCents()]);
  if (data === null) return <EmptyState title="Base de données non branchée">La fiche sera modifiable dès que Supabase sera configuré.</EmptyState>;
  if (!data.item) notFound();
  const { item, measures, defects } = data;
  const { next } = await getItemNeighbours(item.item_number);
  return (
    <>
      <PageHeader title={`Modifier ${item.code}`} description={item.title ?? undefined} />
      <div className="flex flex-col-reverse gap-5 lg:flex-row lg:items-start">
      <ItemForm
        descriptionTemplate={templates.description}
        hasPhotos={data.photos.length > 0}
        returnTo={retour}
        nextCode={next}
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
        <aside aria-label="Photos de l’article" className="flex w-full flex-col gap-2 lg:sticky lg:top-4 lg:w-[420px] lg:shrink-0">
          <h2 className="m-0 text-[13px] font-[550]">
            Photos <span className="font-normal text-subtle">· {data.photos.length ? "cliquez pour agrandir, vérifiez les défauts annoncés" : "aucune pour l’instant"}</span>
          </h2>
          <PanelPhotos photos={data.photos} tall itemId={item.id} />
        </aside>
      </div>
    </>
  );
}
