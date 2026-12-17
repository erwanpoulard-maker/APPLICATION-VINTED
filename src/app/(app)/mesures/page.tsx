import { Suspense } from "react";
import Link from "next/link";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconRuler } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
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
        title="Mesures à saisir"
        description="Deux façons : le fichier Excel (le plus rapide pour un gros lot), ou taper ici le chiffre en cm dans la case qui porte le nom de la mesure. Tout s’enregistre seul et s’ajoute à la description. Pour les jeans et les hauts, Vendia en déduit la taille et te dit d’où elle vient ; tu peux toujours la changer."
      />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Sheet searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Sheet({ searchParams }: { searchParams: PageProps<"/mesures">["searchParams"] }) {
  const all = (await searchParams).tous === "1";
  const [everything, guides] = await Promise.all([
    listItemsForMeasures(false),
    createClient().then((c) => (c ? loadSizeGuides(c) : null)),
  ]);
  const rows = everything && (all ? everything : everything.filter((r) => Object.keys(r.values).length === 0 && (r.fields.length > 0 || !r.category)));
  const tab = (on: boolean) =>
    cn(
      "rounded-md border px-3 py-1.5 text-[13px] font-[550] no-underline transition-colors",
      on ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-muted hover:bg-sunken",
    );
  return (
    <div className="flex flex-col gap-3">
      {everything?.length ? <MeasuresImport items={everything} /> : null}
      <h2 className="m-0 mt-2 text-[15px] font-[650]">Ou tapez les mesures ici, article par article</h2>
      <nav aria-label="Filtre" className="flex gap-1.5">
        <Link href="/mesures" className={tab(!all)}>
          Sans mesures
        </Link>
        <Link href="/mesures?tous=1" className={tab(all)}>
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
        <MeasuresSheet rows={rows} guides={guides} />
      )}
    </div>
  );
}
