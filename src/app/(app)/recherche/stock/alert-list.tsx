"use client";

import { useEffect, useTransition } from "react";
import Link from "next/link";
import { CardTitle } from "@/components/ui/card";
import { stockSeen } from "@/lib/stock/extension";
import { plural } from "@/lib/text/plural";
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
  /** Là où il y a quelque chose à faire. */
  href: string | null;
}

/** Rouge : ça presse. Jaune : ça attend. Bleu : une bonne nouvelle. */
const TON: Record<string, "presse" | "attend" | "bien"> = {
  a_retirer: "presse",
  taille_epuisee: "presse",
  epuise: "presse",
  retire: "presse",
  surveillance: "presse",
  a_recommander: "attend",
  stock_faible: "attend",
  retour: "bien",
};
/** Les autres se déplient. */
const MONTREES = 4;

function Alertes({ liste }: { liste: AlertView[] }) {
  return (
    <ul className="ds-alertes">
      {liste.map((a) => (
        <li key={a.id} data-ton={TON[a.kind]} data-nouveau={a.isNew || undefined}>
          <p>
            <b>{a.href ? <Link href={a.href}>{a.title}</Link> : a.title}</b>{" "}
            <small>
              {a.when}
              {a.shop ? `, boutique ${a.shop}` : ""}
            </small>
          </p>
          {a.body ? <p>{a.body}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Alertes de stock, les plus récentes d'abord. Ouvrir la page les marque comme vues
 * (le bandeau et le chiffre sur l'icône s'effacent), mais les nouvelles restent signalées jusqu'à la prochaine visite.
 */
export function AlertList({ alerts }: { alerts: AlertView[] }) {
  const [pending, start] = useTransition();
  const nouvelles = alerts.filter((a) => a.isNew);
  const fresh = nouvelles.map((a) => a.id).join(",");

  useEffect(() => {
    if (!fresh) return;
    void markAlertsSeen(fresh.split(",")).then(() => stockSeen());
    const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
    nav.clearAppBadge?.().catch(() => {});
  }, [fresh]);

  if (!alerts.length) return null;
  const montrees = Math.max(nouvelles.length, MONTREES);
  const reste = alerts.slice(montrees);
  return (
    <section>
      <CardTitle aside={nouvelles.length ? plural(nouvelles.length, "nouvelle(s)") : undefined}>Alertes</CardTitle>
      <Alertes liste={alerts.slice(0, montrees)} />
      {reste.length ? (
        <details className="mt-3">
          <summary className="rv-lien">{plural(reste.length, "alerte(s) plus ancienne(s)")}</summary>
          <Alertes liste={reste} />
        </details>
      ) : null}
      {alerts.length > nouvelles.length ? (
        <button type="button" disabled={pending} className="rv-lien mt-4" onClick={() => start(async () => void (await clearSeenAlerts()))}>
          Effacer celles déjà vues
        </button>
      ) : null}
    </section>
  );
}
