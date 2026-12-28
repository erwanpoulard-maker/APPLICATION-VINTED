import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DetourageAuto } from "@/components/revers/detourage-auto";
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
    <>
      <div className="rv-plein min-h-[70svh]">
        <Suspense fallback={<Attente />}>
          <Articles searchParams={searchParams} />
        </Suspense>
      </div>
      <nav aria-label="Outils" className="rv-outils rv-plein">
        <ButtonLink href="/articles/en-lot">Modifier plusieurs articles</ButtonLink>
        <Link href="/articles/nouveau" className="rv-lien">
          Saisir un article à la main
        </Link>
        <Link href="/articles/a-completer" className="rv-lien">
          Compléter avec l’IA
        </Link>
        <Link href="/articles/supprimes" className="rv-lien">
          Articles supprimés
        </Link>
        <a href="/articles/export" className="rv-lien" download>
          Sauvegarde Excel
        </a>
      </nav>
    </>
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
  const pieces = rows.map(pieceDe);
  return (
    <>
      <Mur
        key={etape}
        pieces={pieces}
        etape={etape}
        vue={lireVue(q.vue) ?? lireVue(biscuits.get(VUE_COOKIE)?.value) ?? "tableau"}
        tri={q.tri === "numero" ? "numero" : "jour"}
        aujourdhui={jourCourant()}
      />
      <DetourageAuto photos={pieces.map((p) => p.aDetourer)} />
    </>
  );
}
