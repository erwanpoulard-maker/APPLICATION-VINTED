import { Suspense } from "react";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listItemsToComplete } from "@/lib/data/completion";
import { CompletionBoard } from "./completion-board";

export const metadata = { title: "Articles à compléter" };

export default function CompletePage() {
  return (
    <>
      <PageHeader
        title="Articles à compléter"
        description="Ce qui manque à chaque article, d’un coup d’œil. Coche ceux que l’IA doit relire : elle propose ce qu’elle voit sur les photos, tu gardes, corriges ou refuses, article par article. Prix, bac et mesures restent à toi ; un article sans état reçoit ton « Très bon état » par défaut."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Board />
      </Suspense>
    </>
  );
}

async function Board() {
  const rows = await listItemsToComplete();
  if (rows === null) return <EmptyState title="Base de données non branchée" />;
  if (!rows.length) return <EmptyState title="Aucun article en stock" />;
  return <CompletionBoard rows={rows} />;
}
