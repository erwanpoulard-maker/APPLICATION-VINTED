import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listItemsToShip } from "@/lib/data/books";
import { LabelMerger } from "./label-merger";

export const metadata = { title: "Bordereaux" };

export default function LabelsPage() {
  return (
    <>
      <PageHeader
        title="Bordereaux"
        description="Déposez les bordereaux téléchargés depuis Vinted : Vendia en fait un seul PDF à imprimer d’un coup, précédé d’une fiche de préparation (article, bac, bordereau), et garde chaque bordereau sur la fiche de son article pour le réimprimer ou en cas de litige."
      />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const items = await listItemsToShip();
  return (
    <Card>
      <LabelMerger items={items} />
    </Card>
  );
}
