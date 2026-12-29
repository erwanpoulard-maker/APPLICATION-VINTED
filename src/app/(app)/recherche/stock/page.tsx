import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { maintenant } from "@/lib/maintenant";
import { stockPage } from "@/lib/stock/store";
import { StockView } from "./stock-view";

export const metadata = { title: "Suivi du stock" };

export default function StockPage() {
  return (
    <>
      <PageHeader
        title="Suivi du stock"
        description="Les produits que vous gardez sont surveillés sur Temu. Vendia vous prévient quand votre taille, ou le produit entier, n’est plus en stock, et quand il revient."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <StockContent />
      </Suspense>
    </>
  );
}

async function StockContent() {
  const data = await stockPage();
  if (!data) return <EmptyState title="Base de données non branchée">Le suivi du stock a besoin de la base Vendia.</EmptyState>;
  if (!data.ready)
    return (
      <Card className="bg-jaune px-5 py-4">
        <p className="m-0 text-sm">
          Il manque une petite mise à jour de la base : collez le fichier <strong>ajout-suivi-stock.sql</strong> dans Supabase (SQL Editor, New query, Run), puis rechargez cette page.
        </p>
      </Card>
    );
  return <StockView data={data} now={await maintenant()} />;
}
