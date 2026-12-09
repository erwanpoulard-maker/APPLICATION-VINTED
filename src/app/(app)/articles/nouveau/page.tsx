import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/empty-state";
import { listCategories } from "@/lib/data/queries";
import { NewItemForm } from "./new-item-form";

export const metadata = { title: "Nouvel article" };

export default function NewItemPage() {
  return (
    <>
      <PageHeader
        title="Nouvel article"
        description="Un titre court suffit pour commencer (« Sweat gris Nike ») : vous compléterez la fiche plus tard. Le numéro est attribué automatiquement."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <FormWithCategories />
      </Suspense>
    </>
  );
}

async function FormWithCategories() {
  const categories = await listCategories();
  return <NewItemForm categories={categories} />;
}
