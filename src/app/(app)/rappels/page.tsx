import { Suspense } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listOpenReminders } from "@/lib/data/queries";
import { dueBucket } from "@/lib/domain/reminders";
import { formatCents } from "@/lib/money";
import { getLifecycleToDo } from "@/lib/data/publishing";
import { lesNumeros } from "@/lib/data/numeros";
import { ruleLabel } from "@/lib/domain/lifecycle";
import { vuesParId } from "@/lib/revers/vues";
import { LifecycleRow } from "./lifecycle-row";
import { LifecycleRulesForm } from "./lifecycle-rules-form";
import { ReminderButtons } from "./reminder-buttons";

export const metadata = { title: "Rappels" };

export default function RemindersPage() {
  return (
    <>
      <PageHeader
        title="Articles à réexaminer"
        description="Un article en ligne depuis trop longtemps revient ici. Baissez le prix, reportez ou republiez : chaque action est notée dans son historique."
      />
      <Suspense fallback={<Skeleton className="h-48" />}>
        <Lifecycle />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-72" />}>
        <ReminderList />
      </Suspense>
      <p className="m-0 text-xs text-subtle">
        Les rappels arrivent chaque matin, même application fermée, et jamais en double. Le délai avant le rappel « réexaminer le prix » se règle dans les{" "}
        <Link href="/reglages" className="rv-lien">
          réglages
        </Link>
        .
      </p>
    </>
  );
}

async function ReminderList() {
  const [result, cycle, { par }] = await Promise.all([listOpenReminders(), getLifecycleToDo().catch(() => null), lesNumeros()]);
  // Un article déjà proposé par le cycle de vie n'apparaît pas une deuxième fois ici.
  const inCycle = new Set((cycle?.rows ?? []).map((r) => r.itemId));
  const rows = (result?.rows ?? []).filter((r) => !r.item_id || !inCycle.has(r.item_id));
  // Rien d'autre à réexaminer : la carte « Ce que Vendia propose » au-dessus suffit (pas de deuxième carte vide).
  if (!result || rows.length === 0) return null;

  const { now } = result;
  const sections = [
    { title: "En retard", rows: rows.filter((r) => dueBucket(r.due_at, now) === "en_retard") },
    { title: "Aujourd’hui", rows: rows.filter((r) => dueBucket(r.due_at, now) === "aujourdhui") },
    { title: "Dans les 7 jours", rows: rows.filter((r) => dueBucket(r.due_at, now) === "a_venir") },
  ];

  return (
    <div className="flex flex-col gap-4">
      <h2 className="rv-h2">Délai de réexamen atteint</h2>
      {sections.filter((s) => s.rows.length > 0).map((s) => (
        <Card key={s.title}>
          <h2 className="m-0 mb-2 text-[20px] font-bold">
            {s.title} <span className="font-normal text-subtle">{s.rows.length}</span>
          </h2>
          {s.rows.length === 0 ? (
            <p className="m-0 text-sm text-subtle">Rien ici.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {s.rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 border-b border-line py-4">
                  <Link href={`/articles/${r.items?.code}`} className="flex flex-1 flex-col no-underline">
                    <span className="font-bold">{r.items?.title ?? "Article"}</span>
                    <span className="text-xs text-subtle">
                      {r.item_id && par.get(r.item_id) ? `N° ${par.get(r.item_id)} · ` : ""}
                      {formatCents(r.items?.current_price_cents)}
                    </span>
                  </Link>
                  <span className="text-xs text-subtle">
                    échéance {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(r.due_at))}
                  </span>
                  <ReminderButtons id={r.id} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
    </div>
  );
}

/** Cycle de vie : Vendia propose une baisse ou une republication, vous la faites sur Vinted, puis vous cliquez. */
async function Lifecycle() {
  const [data, vues, { par }] = await Promise.all([getLifecycleToDo(), vuesParId(), lesNumeros()]);
  if (!data) return null;
  return (
    <Card>
      <CardTitleLine title="Ce que Vendia propose" count={data.rows.length} />
      {data.rows.length === 0 ? (
        <EmptyState title="Rien à revoir aujourd’hui">Vendia vous préviendra : {data.rules.map(ruleLabel).join(", ")}.</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {data.rows.map((r) => (
            <LifecycleRow
              key={`${r.listingId}:${r.proposal.rule.day}`}
              vue={vues[r.itemId]}
              r={{
                itemId: r.itemId,
                code: r.code,
                numero: par.get(r.itemId) ?? null,
                title: r.title,
                priceCents: r.priceCents,
                listingId: r.listingId,
                thumbUrl: r.thumbUrl,
                age: r.proposal.age,
                day: r.proposal.rule.day,
                action: r.proposal.rule.action,
                percent: r.proposal.rule.percent,
                suggestedCents: r.proposal.suggestedCents,
                atFloor: r.proposal.atFloor,
              }}
            />
          ))}
        </ul>
      )}
      <details className="mt-5">
        <summary className="rv-lien cursor-pointer">Régler les étapes</summary>
        <div className="mt-3">
          <LifecycleRulesForm rules={data.rules} dbReady={data.dbReady} />
        </div>
      </details>
      <p className="m-0 mt-3 text-xs text-subtle">
        Vendia ne change rien sur Vinted : la baisse est proposée, jamais sous votre prix plancher. Vous changez le prix vous-même, puis vous confirmez ici pour garder
        l’historique juste.
      </p>
    </Card>
  );
}

function CardTitleLine({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="m-0 mb-2 text-[20px] font-bold">
      {title} <span className="font-normal text-subtle">{count}</span>
    </h2>
  );
}
