import Link from "next/link";
import { lienAlerte } from "@/lib/stock/evaluate";
import { unseenSummary } from "@/lib/stock/store";
import { HideOn } from "./hide-on";

/**
 * Sur chaque page : une alerte pas encore vue (taille épuisée, à recommander, surveillance arrêtée…).
 * Un toucher mène à la page où il y a quelque chose à faire ; le « Suivi du stock » les marque comme vues.
 */
export async function StockBanner() {
  const { count, latest } = await unseenSummary();
  if (!count || !latest) return null;
  const good = latest.kind === "retour" || latest.kind === "a_recommander";
  const page = count > 1 ? "/recherche/stock" : lienAlerte(latest.kind, latest.product_id);
  return (
    <HideOn path="/recherche/stock">
      <Link
        href={page}
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-2 px-4 py-2.5 text-sm no-underline ${good ?"border-ciel bg-ciel text-ink" : "border-danger bg-danger-soft text-danger"}`}
      >
        <span className="min-w-0 flex-1">
          <b>{count > 1 ? `${count} alertes` : "Alerte"} :</b> {latest.title}
          <span className="max-sm:hidden"> · {latest.body}</span>
        </span>
        <span className="shrink-0 border border-current bg-surface px-3 py-1 text-sm font-bold">Voir</span>
      </Link>
    </HideOn>
  );
}
