import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/empty-state";
import { getTextTemplates, listBrands, listItemsAwaitingPhotos } from "@/lib/data/queries";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ImportWorkspace } from "./import-workspace";

export const metadata = { title: "Importer des photos" };

export default function ImportPage() {
  return (
    <>
      <PageHeader
        title="Importer une séance photo"
        description="Glissez le dossier reçu par LocalSend. Les vêtements sont reconnus sur les photos, vous vérifiez, et les articles se créent avec leurs photos. Vos originaux restent sur votre PC, la position GPS n’est jamais conservée."
      />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Workspace />
      </Suspense>
    </>
  );
}

async function Workspace() {
  const [awaiting, brands, templates] = await Promise.all([listItemsAwaitingPhotos(), listBrands(), getTextTemplates()]);
  return <ImportWorkspace awaiting={awaiting} brands={brands} descriptionTemplate={templates.description} connected={isSupabaseConfigured} />;
}
