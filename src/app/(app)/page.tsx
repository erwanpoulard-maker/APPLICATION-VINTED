import { plural } from "@/lib/text/plural";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle, Kpi } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { IconCalendar, IconChevronRight, IconClock, IconGroups, IconImport, IconList, IconPlus, IconSend } from "@/components/ui/icons";
import { currentMonth, monthName, monthPlan } from "@/lib/advice/seasons";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { getDashboardStats } from "@/lib/data/queries";
import { getPublishingSummary } from "@/lib/data/publishing";
import type { ItemStatus } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";

export const metadata = { title: "Tableau de bord" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        eyebrow={<Today />}
        title="Bonjour, voici votre atelier"
        actions={
          <>
            <ButtonLink href="/articles/nouveau">
              <IconPlus />
              Nouvel article
            </ButtonLink>
            <ButtonLink href="/importer" variant="primary">
              <IconImport size={16} />
              Importer des photos
            </ButtonLink>
          </>
        }
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardData />
      </Suspense>
    </>
  );
}

function Today() {
  return (
    <Suspense fallback={<span>&nbsp;</span>}>
      <TodayLabel />
    </Suspense>
  );
}

async function TodayLabel() {
  // L'heure courante rend ce fragment dynamique : il est donc calculé à chaque visite.
  await connection();
  const label = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date());
  return <span className="first-letter:uppercase">{label}</span>;
}

function DashboardSkeleton() {
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(210px,1fr))] sm:gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[110px]" />
        ))}
      </div>
      <Skeleton className="h-56" />
    </>
  );
}

const STOCK_BAR: { status: ItemStatus; color: string }[] = [
  { status: "brouillon", color: "#B9C2BC" },
  { status: "pret", color: "#5C84E6" },
  { status: "publie", color: "#0E6B4F" },
  { status: "reserve", color: "#3A9BB3" },
  { status: "en_pause", color: "#8E94A3" },
];

async function DashboardData() {
  const [stats, pub] = await Promise.all([getDashboardStats(), getPublishingSummary()]);
  const s = stats ?? {
    inStock: 0,
    toPrepare: 0,
    onSale: 0,
    soldThisMonth: 0,
    revenueThisMonthCents: 0,
    purchaseInStockCents: 0,
    dueReminders: 0,
    dueReminderItemIds: [],
    photosToSort: 0,
    readyToPublish: 0,
    byStatus: {},
  };
  // Un article proposé par le cycle de vie ET par le rappel ne compte qu'une fois.
  const toReview = new Set([...pub.lifecycleItemIds, ...s.dueReminderItemIds]).size;
  const month = currentMonth();
  const season = monthPlan(month);

  return (
    <>
      <section aria-label="Indicateurs" className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(210px,1fr))] sm:gap-3">
        <Kpi label="Articles en stock" value={s.inStock} hint={`dont ${s.toPrepare} à préparer`} />
        <Kpi label="En vente sur Vinted" value={s.onSale} hint={`${plural(pub.ready, "annonce(s) prête(s)")} à publier`} />
        <Kpi label="Achats en stock" value={formatCents(s.purchaseInStockCents, { round: true })} hint="somme des prix d’achat saisis" />
        <Kpi
          dark
          label="Chiffre d’affaires du mois"
          value={formatCents(s.revenueThisMonthCents, { round: true })}
          hint={
            s.soldThisMonth
              ? `${plural(s.soldThisMonth, "vente(s)")}, panier moyen ${formatCents(Math.round(s.revenueThisMonthCents / s.soldThisMonth))}`
              : "aucune vente enregistrée ce mois"
          }
        />
      </section>

      <section className="flex flex-wrap gap-4">
        <Card className="flex-[2_1_520px]">
          <CardTitle aside={`${s.inStock} articles actifs`}>Répartition du stock</CardTitle>
          {s.inStock === 0 ? (
            <p className="m-0 text-sm text-subtle">
              Aucun article pour l’instant. Commencez par <Link href="/articles/nouveau" className="font-[550] text-pin">saisir les articles de votre séance</Link>, puis importez les photos.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              <div role="img" aria-label="Répartition du stock par statut" className="flex h-3 gap-0.5 overflow-hidden rounded-full">
                {STOCK_BAR.map(({ status, color }) =>
                  s.byStatus[status] ? <span key={status} style={{ flex: s.byStatus[status], background: color }} /> : null,
                )}
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-x-4 gap-y-2.5">
                {STOCK_BAR.map(({ status }) => (
                  <div key={status} className="flex items-center gap-2">
                    <StatusBadge status={status} />
                    <span className="ml-auto text-[13px] font-semibold tabular-nums">{s.byStatus[status] ?? 0}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="flex-[1_1_300px] gap-1">
          <CardTitle>À faire aujourd’hui</CardTitle>
          <TodoLink
            href="/publication"
            tone="blue"
            icon={<IconSend size={16} />}
            done={pub.toPublishToday === 0}
            title={`${plural(pub.toPublishToday, "annonce(s)")} à publier aujourd’hui`}
            hint={`vers ${pub.time.replace(":", " h ").replace(/ 00$/, "")}, d’après votre planning`}
          />
          <TodoLink
            href="/rappels"
            tone="orange"
            icon={<IconClock />}
            done={toReview === 0}
            title={`${plural(toReview, "annonce(s)")} à réexaminer`}
            hint={pub.lifecycle ? `dont ${plural(pub.lifecycle, "proposition(s)")} de baisse ou de republication` : "baisse ou republication proposée"}
          />
          <TodoLink href="/regroupement" tone="green" done={s.photosToSort === 0} icon={<IconGroups />} title={`${plural(s.photosToSort, "photo(s)")} à trier`} hint="à rattacher à un article" />
          <TodoLink href="/articles/a-completer" tone="neutral" done={s.toPrepare === 0} icon={<IconList />} title={`${plural(s.toPrepare, "fiche(s)")} à compléter`} hint="ce qui manque à chacune, et l’IA remplit le reste" />
          <TodoLink
            href="/saisons"
            tone="neutral"
            icon={<IconCalendar />}
            title={`En ${monthName(month)} : ${season.publish.slice(0, 2).map((g) => g.label.toLowerCase()).join(", ")}`}
            hint="ce qui se vend le mieux en ce moment"
          />
        </Card>
      </section>
    </>
  );
}

function TodoLink({ href, icon, title, hint, tone, done = false }: { href: string; icon: React.ReactNode; title: string; hint: string; tone: string; done?: boolean }) {
  // Rien à faire : la ligne reste, mais s'efface pour laisser ressortir le reste.
  return (
    <Link href={href} className={`-mx-2.5 flex items-center gap-3 rounded-md p-2.5 no-underline transition-colors hover:bg-sunken ${done ? "opacity-50" : ""}`}>
      <span className={`tone-${tone} flex size-[34px] items-center justify-center rounded-md`}>{icon}</span>
      <span className="flex flex-1 flex-col">
        <span className="text-sm font-[550]">{title}</span>
        <span className="text-xs text-subtle">{hint}</span>
      </span>
      <IconChevronRight className="text-subtle" />
    </Link>
  );
}
