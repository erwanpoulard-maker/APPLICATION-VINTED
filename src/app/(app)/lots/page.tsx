import { plural } from "@/lib/text/plural";
import { Suspense } from "react";
import Link from "next/link";
import { Card, CardTitle, Kpi } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { listLots } from "@/lib/data/books";
import { formatCents, formatCentsInput } from "@/lib/money";
import { AddItemsForm, LotActions, LotForm, RemoveFromLot } from "./lot-forms";

export const metadata = { title: "Lots fournisseur" };

export default function LotsPage() {
  return (
    <>
      <PageHeader
        title="Lots fournisseur"
        description="Un achat groupé, par exemple 40 pièces pour 120 €. Rattachez-y les articles : Vendia suit ce qui est vendu, ce qui est rentré, et si le lot est remboursé."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Lots />
      </Suspense>
    </>
  );
}

async function Lots() {
  const { lots, dbReady } = await listLots();
  return (
    <div className="flex flex-col gap-12">
      <Card>
        <CardTitle>Nouveau lot</CardTitle>
        <LotForm />
        {!dbReady ? <p className="m-0 mt-2 text-xs text-subtle">La création des lots marchera une fois ajout-argent.sql passé dans Supabase.</p> : null}
      </Card>

      {lots.length === 0 ? (
        <EmptyState title="Aucun lot pour l’instant">Créez votre premier lot ci-dessus, puis ajoutez-y les articles.</EmptyState>
      ) : (
        lots.map((l) => (
          <Card key={l.id}>
            <CardTitle aside={[l.supplier, l.bought_at ? new Date(`${l.bought_at}T12:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC" }) : null].filter(Boolean).join(" · ")}>
              Lot {l.code}
            </CardTitle>
            <section className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
              <Kpi label="Articles" value={l.stats.count} hint={`${plural(l.stats.sold, "vendu(s)")}, ${l.stats.inStock} en stock`} />
              <Kpi label="Coût" value={formatCents(l.stats.cost, { round: true })} hint={l.total_cost_cents != null ? "prix total du lot" : "somme des prix d’achat"} />
              <Kpi label="Rentré" value={formatCents(l.stats.revenue, { round: true })} hint={l.stats.recoveredPct != null ? `${l.stats.recoveredPct} % du coût` : "coût inconnu"} />
              <Kpi dark={l.stats.profit >= 0} label="Bénéfice" value={formatCents(l.stats.profit, { round: true })} hint={`${l.stats.profit >= 0 ? "lot remboursé" : "pas encore remboursé"}${l.stats.fees ? `, ${formatCents(l.stats.fees, { round: true })} de frais retirés` : ""}`} />
            </section>
            <div className="mt-8 flex flex-col gap-5">
              <AddItemsForm lotId={l.id} />
              {l.items.length ? (
                <ul className="m-0 grid list-none gap-x-10 p-0 sm:grid-cols-2">
                  {l.items.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 border-b border-line py-2.5">
                      <Link href={`/articles/${i.code}`} className="flex min-w-0 flex-1 items-center gap-2 no-underline">
                        <span className="text-xs text-subtle">{i.code}</span>
                        <span className="truncate">{i.title}</span>
                      </Link>
                      <StatusBadge status={i.status} />
                      <span className="w-16 text-right text-xs tabular-nums text-subtle">{i.saleCents != null ? formatCents(i.saleCents) : ""}</span>
                      <RemoveFromLot itemId={i.id} />
                    </li>
                  ))}
                </ul>
              ) : null}
              <details>
                <summary className="rv-lien cursor-pointer">Modifier le lot</summary>
                <div className="mt-5 flex flex-col gap-5">
                  <LotForm initial={{ id: l.id, code: l.code, supplier: l.supplier, bought_at: l.bought_at, cost: formatCentsInput(l.total_cost_cents) ?? "", notes: l.notes }} />
                  <LotActions lotId={l.id} code={l.code} hasCost={l.total_cost_cents != null} />
                </div>
              </details>
              {l.notes ? <p className="m-0 text-xs text-subtle">{l.notes}</p> : null}
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
