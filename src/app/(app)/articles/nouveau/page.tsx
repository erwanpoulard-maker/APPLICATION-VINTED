import { PageHeader } from "@/components/ui/page-header";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/empty-state";
import { getTextTemplates } from "@/lib/data/queries";
import { lesNumeros } from "@/lib/data/numeros";
import { getMinMarginCents } from "@/lib/data/pricing-settings";
import { proposerNumero } from "@/lib/domain/numero";
import { ItemForm } from "../item-form";

export const metadata = { title: "Nouvel article" };

export default function NewItemPage() {
  return (
    <>
      <PageHeader
        title="Nouvel article"
        description="Le plus rapide reste d’importer la séance photo : les articles se créent tout seuls. Ici, on saisit tout à la main."
      />
      <Suspense fallback={<Skeleton className="h-[520px]" />}>
        <NewForm />
      </Suspense>
    </>
  );
}

async function NewForm() {
  const [templates, minMarginCents, numeros] = await Promise.all([getTextTemplates(), getMinMarginCents(), lesNumeros()]);
  return <ItemForm descriptionTemplate={templates.description} minMarginCents={minMarginCents} numero={numeros.pret ? { idee: proposerNumero(numeros.articles, null) } : undefined} />;
}
