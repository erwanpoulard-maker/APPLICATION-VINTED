import { Suspense } from "react";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listItemsToComplete } from "@/lib/data/completion";
import { vuesParId } from "@/lib/revers/vues";
import { CompletionBoard } from "./completion-board";

export const metadata = { title: "Articles à compléter" };

export default function CompletePage() {
  return (
    <>
      <PageHeader
        title="Articles à compléter"
        description="Ce qui manque à chaque article. Cochez ceux que l’IA doit relire : elle propose ce qu’elle voit sur les photos, vous gardez, corrigez ou refusez. Prix, bac et mesures restent à vous."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Board />
      </Suspense>
    </>
  );
}

async function Board() {
  const [rows, vues] = await Promise.all([listItemsToComplete(), vuesParId()]);
  if (rows === null) return <EmptyState title="Base de données non branchée" />;
  if (!rows.length) return <EmptyState title="Aucun article en stock" />;
  return <CompletionBoard rows={rows} vues={vues} />;
}
