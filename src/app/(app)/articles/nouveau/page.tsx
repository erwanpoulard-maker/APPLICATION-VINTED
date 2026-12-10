import { PageHeader } from "@/components/ui/page-header";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/empty-state";
import { getTextTemplates } from "@/lib/data/queries";
import { getMinMarginCents } from "@/lib/data/pricing-settings";
import { ItemForm } from "../item-form";

export const metadata = { title: "Nouvel article" };

export default function NewItemPage() {
  return (
    <>
      <PageHeader
        title="Nouvel article"
        description="Le plus rapide reste d’importer la séance photo : les articles se créent tout seuls. Ici, saisie à la main ; le numéro est attribué automatiquement."
      />
      <Suspense fallback={<Skeleton className="h-[520px]" />}>
        <NewForm />
      </Suspense>
    </>
  );
}

async function NewForm() {
  const [templates, minMarginCents] = await Promise.all([getTextTemplates(), getMinMarginCents()]);
  return <ItemForm descriptionTemplate={templates.description} minMarginCents={minMarginCents} />;
}
