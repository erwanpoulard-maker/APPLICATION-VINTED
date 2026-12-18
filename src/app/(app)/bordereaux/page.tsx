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
        description="Quand vous téléchargez un bordereau sur Vinted, l’extension le garde et Vendia le range tout seul sur la fiche de l’article, marqué vendu. Ici : imprimer plusieurs bordereaux d’un coup avec la fiche de préparation, ou relier à la main un bordereau dont l’article n’a pas été retrouvé."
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
