import { Suspense } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconBell } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listOpenReminders } from "@/lib/data/queries";
import { dueBucket } from "@/lib/domain/reminders";
import { formatCents } from "@/lib/money";

export const metadata = { title: "Rappels" };

export default function RemindersPage() {
  return (
    <>
      <PageHeader
        title="Articles à réexaminer"
        description="Un article en ligne depuis trop longtemps revient ici. Baissez le prix, reportez ou republiez : chaque action est notée dans son historique."
      />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <ReminderList />
      </Suspense>
      <p className="m-0 text-xs text-subtle">
        Les rappels sont calculés par le serveur chaque matin, même application fermée, et jamais en double. Délai par défaut : 21 jours après publication, réglable dans les{" "}
        <Link href="/reglages" className="text-pin">
          réglages
        </Link>
        .
      </p>
    </>
  );
}

async function ReminderList() {
  const result = await listOpenReminders();
  if (!result || result.rows.length === 0) {
    return (
      <EmptyState icon={<IconBell />} title="Rien à réexaminer">
        Dès qu’un article est publié, son rappel apparaîtra ici une semaine avant l’échéance.
      </EmptyState>
    );
  }

  const { rows, now } = result;
  const sections = [
    { title: "En retard", rows: rows.filter((r) => dueBucket(r.due_at, now) === "en_retard") },
    { title: "Aujourd’hui", rows: rows.filter((r) => dueBucket(r.due_at, now) === "aujourdhui") },
    { title: "Dans les 7 jours", rows: rows.filter((r) => dueBucket(r.due_at, now) === "a_venir") },
  ];

  return (
    <div className="flex flex-col gap-4">
      {sections.map((s) => (
        <Card key={s.title}>
          <h2 className="m-0 mb-3 text-[15px] font-semibold">
            {s.title} <span className="font-normal text-subtle">{s.rows.length}</span>
          </h2>
          {s.rows.length === 0 ? (
            <p className="m-0 text-sm text-subtle">Rien ici.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {s.rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2.5 last:border-0">
                  <Link href={`/articles/${r.items?.code}`} className="flex flex-1 flex-col no-underline">
                    <span className="text-sm font-[550]">{r.items?.title ?? "Article"}</span>
                    <span className="font-mono text-xs text-subtle">
                      {r.items?.code} · {formatCents(r.items?.current_price_cents)}
                    </span>
                  </Link>
                  <span className="text-xs text-subtle">
                    échéance {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(r.due_at))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
    </div>
  );
}
