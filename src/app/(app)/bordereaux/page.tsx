import { Suspense } from "react";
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
        description="Téléchargé sur Vinted, un bordereau se range tout seul sur la fiche de l’article, marqué vendu. Ici, vous en imprimez plusieurs d’un coup, ou reliez celui dont l’article n’a pas été retrouvé."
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
    <LabelMerger items={items} />
  );
}
