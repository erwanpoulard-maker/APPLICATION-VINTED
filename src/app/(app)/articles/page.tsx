import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { listItems } from "@/lib/data/queries";
import { ITEM_STATUSES, type ItemStatus } from "@/lib/domain/status";
import { ETAPES, etapeDe, type Etape } from "@/lib/revers/etapes";
import { jourCourant } from "@/lib/revers/jours";
import { pieceDe } from "@/lib/revers/piece";
import { Mur } from "./mur";
import { lireVue, VUE_COOKIE } from "./vue";

export const metadata = { title: "Articles" };

export default function ArticlesPage({ searchParams }: PageProps<"/articles">) {
  return (
    <div className="rv-plein min-h-[70svh]">
      <Suspense fallback={<Attente />}>
        <Articles searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function Attente() {
  return (
    <>
      <div className="rv-tete">
        <h1>Articles</h1>
      </div>
      <div className="px-(--gouttiere)" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="mb-px h-[68px] bg-sunken" />
        ))}
      </div>
    </>
  );
}

async function Articles({ searchParams }: { searchParams: PageProps<"/articles">["searchParams"] }) {
  const q = await searchParams;
  // Anciennes adresses : le panneau latéral et le filtre par statut.
  if (typeof q.ouvert === "string") redirect(`/articles/${encodeURIComponent(q.ouvert)}`);
  const statut = typeof q.statut === "string" && (ITEM_STATUSES as readonly string[]).includes(q.statut) ? etapeDe(q.statut as ItemStatus) : null;
  const etape = ETAPES.find((e) => e.cle === q.etape)?.cle ?? statut ?? ("tous" as Etape | "tous");
  const [rows, biscuits] = await Promise.all([listItems(), cookies()]);
  if (!rows) return <EmptyState title="Base de données non branchée">Vos articles s’afficheront ici dès que Supabase sera configuré.</EmptyState>;
  return (
    <Mur
      key={etape}
      pieces={rows.map(pieceDe)}
      etape={etape}
      vue={lireVue(q.vue) ?? lireVue(biscuits.get(VUE_COOKIE)?.value) ?? "tableau"}
      tri={q.tri === "numero" ? "numero" : "jour"}
      aujourdhui={jourCourant()}
    />
  );
}
