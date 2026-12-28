import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listSupprimes } from "@/lib/data/supprimes";
import { direJour, jourCourant, jourDe } from "@/lib/revers/jours";
import { Reprendre } from "./reprendre";

export const metadata = { title: "Articles supprimés" };

export default function SupprimesPage() {
  return (
    <>
      <PageHeader title="Articles supprimés" description="Ils n’apparaissent plus nulle part, mais leurs photos et leurs informations sont gardées. Reprenez-en un quand vous voulez." />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Liste />
      </Suspense>
    </>
  );
}

async function Liste() {
  const articles = await listSupprimes();
  if (!articles) return <EmptyState title="Base de données non branchée" />;
  if (!articles.length)
    return (
      <EmptyState title="Rien ici" action={<ButtonLink href="/articles">Voir mes articles</ButtonLink>}>
        Un article supprimé arrive ici, au cas où vous changeriez d’avis.
      </EmptyState>
    );
  const aujourdhui = jourCourant();
  return (
    <ul className="rv-planlist max-w-[980px]">
      {articles.map((a) => (
        <li key={a.id}>
          <span className="rv-vignette rv-pleine">
            {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
            {a.mini ? <img src={a.mini} alt="" loading="lazy" /> : null}
          </span>
          <span className="rv-n flex-1">
            {a.titre}
            <small>Supprimé {direJour(jourDe(a.quand), aujourdhui).toLowerCase()}</small>
          </span>
          <Reprendre itemId={a.id} />
        </li>
      ))}
    </ul>
  );
}
