import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getItemByCode, getItemNeighbours, getTextTemplates } from "@/lib/data/queries";
import { lesNumeros } from "@/lib/data/numeros";
import { getMinMarginCents } from "@/lib/data/pricing-settings";
import { proposerNumero } from "@/lib/domain/numero";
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
  const retour = typeof query.retour === "string" && /^\/articles(?=[/?]|$)/.test(query.retour) ? query.retour : undefined;
  const [data, templates, minMarginCents] = await Promise.all([getItemByCode(decodeURIComponent(code)), getTextTemplates(), getMinMarginCents()]);
  if (data === null) return <EmptyState title="Base de données non branchée">La fiche sera modifiable dès que Supabase sera configuré.</EmptyState>;
  if (!data.item) notFound();
  const { item, measures, defects } = data;
  const [{ next }, numeros] = await Promise.all([getItemNeighbours(item.item_number), lesNumeros()]);
  return (
    <>
      <PageHeader title="Modifier" description={[item.numero && `N° ${item.numero}`, item.title].filter(Boolean).join(", ") || undefined} />
      <div className="flex flex-col-reverse gap-8 lg:gap-14 lg:flex-row lg:items-start">
      <ItemForm
        descriptionTemplate={templates.description}
        hasPhotos={data.photos.length > 0}
        returnTo={retour}
        nextCode={next}
        minMarginCents={minMarginCents}
        numero={numeros.pret ? { idee: proposerNumero(numeros.articles, item.id) } : undefined}
        initial={{
          ...(() => {
            const texts = listingTexts(data, templates);
            return { description: texts.description, descriptionAuto: texts.generated ? texts.description : null };
          })(),
          itemId: item.id,
          code: item.code,
          numero: item.numero,
          title: item.title,
          categoryKey: item.categories?.key ?? null,
          size: item.size_label,
          brand: item.brands?.name,
          color: item.color,
          material: item.material,
          condition: item.condition,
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
        <aside aria-label="Photos de l’article" className="flex w-full flex-col gap-2 lg:sticky lg:top-[calc(var(--bar)+20px)] lg:w-[460px] lg:shrink-0">
                    <PanelPhotos photos={data.photos} tall itemId={item.id} />
        </aside>
      </div>
    </>
  );
}
