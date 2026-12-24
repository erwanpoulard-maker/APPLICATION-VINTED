import { Suspense } from "react";
import Link from "next/link";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconRuler } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { vuesParId } from "@/lib/revers/vues";
import { listItemsForMeasures } from "@/lib/data/queries";
import { createClient } from "@/lib/supabase/server";
import { loadSizeGuides } from "@/lib/sizing/for-item";
import { MeasuresSheet } from "./measures-sheet";
import { MeasuresImport } from "./measures-import";

export const metadata = { title: "Mesures à saisir" };

export default function MeasuresPage({ searchParams }: PageProps<"/mesures">) {
  return (
    <>
      <PageHeader
        title="Mesures"
        description="Tapez les centimètres, Entrée passe à la case suivante. Tout s’enregistre seul et s’ajoute à la description. Pour un gros lot, il y a aussi un fichier Excel en bas de page."
      />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Sheet searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Sheet({ searchParams }: { searchParams: PageProps<"/mesures">["searchParams"] }) {
  const all = (await searchParams).tous === "1";
  const [everything, guides, vues] = await Promise.all([
    listItemsForMeasures(false),
    createClient().then((c) => (c ? loadSizeGuides(c) : null)),
    vuesParId(),
  ]);
  const rows = everything && (all ? everything : everything.filter((r) => Object.keys(r.values).length === 0 && (r.fields.length > 0 || !r.category)));
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Filtre" className="flex gap-1.5">
        <Link href="/mesures" className="rv-puce" data-on={!all || undefined}>
          Sans mesures
        </Link>
        <Link href="/mesures?tous=1" className="rv-puce" data-on={all || undefined}>
          Tous les articles en stock
        </Link>
      </nav>
      {rows === null ? (
        <EmptyState title="Base de données non branchée">Les articles apparaîtront ici dès que Supabase sera configuré.</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState icon={<IconRuler />} title="Tout est mesuré">
          Aucun article en stock n’attend de mesures.
        </EmptyState>
      ) : (
        <MeasuresSheet rows={rows} guides={guides} vues={vues} />
      )}
      {everything?.length ? <MeasuresImport items={everything} /> : null}
    </div>
  );
}
