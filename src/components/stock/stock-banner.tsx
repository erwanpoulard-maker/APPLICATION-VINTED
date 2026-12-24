import Link from "next/link";
import { unseenSummary } from "@/lib/stock/store";
import { HideOn } from "./hide-on";

/**
 * Sur chaque page : une alerte de stock pas encore vue (taille épuisée, produit épuisé…).
 * Un toucher mène au « Suivi du stock », qui la marque comme vue.
 */
export async function StockBanner() {
  const { count, latest } = await unseenSummary();
  if (!count || !latest) return null;
  const good = latest.kind === "retour";
  return (
    <HideOn path="/recherche/stock">
      <Link
        href="/recherche/stock"
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-2 px-4 py-2.5 text-sm no-underline ${good ?"border-ciel bg-ciel text-ink" : "border-danger bg-danger-soft text-danger"}`}
      >
        <span className="min-w-0 flex-1">
          <b>{count > 1 ? `${count} alertes de stock` : "Alerte de stock"} :</b> {latest.title}
          <span className="max-sm:hidden"> · {latest.body}</span>
        </span>
        <span className="shrink-0 border border-current bg-white px-3 py-1 text-sm font-bold">Voir</span>
      </Link>
    </HideOn>
  );
}
