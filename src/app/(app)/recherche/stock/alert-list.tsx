"use client";

import { useEffect, useTransition } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { stockSeen } from "@/lib/stock/extension";
import { clearSeenAlerts, markAlertsSeen } from "./actions";

export interface AlertView {
  id: string;
  kind: string;
  title: string;
  body: string;
  when: string;
  /** Boutique de l'alerte, quand ce n'est pas celle ouverte. */
  shop: string | null;
  isNew: boolean;
}

const TONE: Record<string, string> = {
  taille_epuisee: "border-l-[#c0392b] bg-[#fdf3f2]",
  epuise: "border-l-[#c0392b] bg-[#fdf3f2]",
  retire: "border-l-[#c0392b] bg-[#fdf3f2]",
  stock_faible: "border-l-[#d98e04] bg-[#fffaf0]",
  retour: "border-l-[#2e8b57] bg-[#f1faf4]",
  prix: "border-l-[#4f5bd5] bg-[#f4f5ff]",
};

/**
 * Alertes de stock, les plus récentes d'abord. Ouvrir la page les marque comme vues
 * (le bandeau et le chiffre sur l'icône s'effacent), mais elles restent signalées « Nouveau » jusqu'à la prochaine visite.
 */
export function AlertList({ alerts }: { alerts: AlertView[] }) {
  const [pending, start] = useTransition();
  const fresh = alerts.filter((a) => a.isNew).map((a) => a.id).join(",");

  useEffect(() => {
    if (!fresh) return;
    markAlertsSeen(fresh.split(",")).then(() => stockSeen());
    const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
    nav.clearAppBadge?.().catch(() => {});
  }, [fresh]);

  if (!alerts.length)
    return (
      <Card>
        <CardTitle>Alertes</CardTitle>
        <p className="m-0 text-sm text-subtle">Aucune alerte pour l’instant. Vous serez prévenu ici, sur votre PC et sur votre téléphone dès qu’un produit suivi change.</p>
      </Card>
    );

  const seen = alerts.some((a) => !a.isNew);
  return (
    <Card>
      <CardTitle aside={`${alerts.filter((a) => a.isNew).length} nouvelle(s)`}>Alertes</CardTitle>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {alerts.map((a) => (
          <li key={a.id} className={cn("flex flex-col gap-0.5 rounded-md border-l-4 px-3 py-2", TONE[a.kind] ?? "border-l-line-strong bg-sunken")}>
            <p className="m-0 flex flex-wrap items-center gap-2 text-sm font-semibold">
              {a.isNew ? <span className="rounded-full bg-pin px-2 py-0.5 text-[11px] font-semibold text-white">Nouveau</span> : null}
              {a.title}
              <span className="text-xs font-normal text-subtle">
                {a.when}
                {a.shop ? ` · boutique ${a.shop}` : ""}
              </span>
            </p>
            {a.body ? <p className="m-0 text-[13px] leading-snug">{a.body}</p> : null}
          </li>
        ))}
      </ul>
      {seen ? (
        <button type="button" disabled={pending} className="mt-3 self-start text-xs text-subtle underline disabled:opacity-60" onClick={() => start(async () => void (await clearSeenAlerts()))}>
          Effacer les alertes déjà vues
        </button>
      ) : null}
    </Card>
  );
}
