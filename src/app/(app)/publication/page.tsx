import { plural } from "@/lib/text/plural";
import { Suspense } from "react";
import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconSend } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button";
import { getPublishPlan, type PlanItem } from "@/lib/data/publishing";
import { WEEKDAYS } from "@/lib/domain/publish-plan";
import { formatCents } from "@/lib/money";
import { PhotoCheckNote } from "../articles/photo-check-note";
import { StepButtons } from "../articles/step-buttons";
import { MainPhotoOffer } from "../articles/main-photo-offer";
import { PhotosToggle } from "./photos-toggle";
import { MarkAllReady } from "./mark-all-ready";
import { DraftBadge } from "@/components/extension/draft-badge";
import { PublishSettingsForm } from "./publish-settings-form";
import { DraftSeries } from "./draft-series";

export const metadata = { title: "À publier" };

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

export default function PublicationPage() {
  return (
    <>
      <PageHeader
        title="À publier"
        description="Vos annonces prêtes, réparties sur la semaine. Publiez celles du jour sur Vinted, puis cliquez « Marquer en vente » : le planning se recalcule tout seul."
        actions={<ButtonLink href="/publication/modeles">Modèles d’annonce</ButtonLink>}
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Plan />
      </Suspense>
    </>
  );
}

async function Plan() {
  const data = await getPublishPlan();
  if (!data) return <EmptyState title="Base de données non branchée" />;
  const { settings, plan, notReady, publishedToday, readyCount } = data;
  // Brouillons en série : les prêtes d'abord, puis les incomplètes (l'avertissement reste, il ne bloque plus).
  // Seule exception : sans aucune photo, Vinted n'enregistre pas l'annonce.
  const shown = (m: string[]) => m.filter((x) => x !== "photos à compléter");
  const seriesItems = [
    ...[...plan.days.flatMap((d) => d.items), ...plan.later].map((i) => ({ code: i.code, title: i.title ?? "Sans titre", thumbUrl: i.thumbUrl })),
    ...notReady
      .filter((i) => !i.missing.includes("photos"))
      .map((i) => ({ code: i.code, title: i.title ?? "Sans titre", thumbUrl: i.thumbUrl, missing: shown(i.missing) })),
  ];
  const noPhoto = notReady.filter((i) => i.missing.includes("photos")).length;
  const hour = settings.publish.time.replace(":", " h ").replace(/ 00$/, "");

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle aside={`${plural(readyCount, "annonce(s) prête(s)")} · ${plural(publishedToday, "publiée(s)")} aujourd’hui`}>Mon rythme</CardTitle>
        <PublishSettingsForm initial={settings.publish} dbReady={settings.dbReady} />
      </Card>

      {seriesItems.length || noPhoto ? <DraftSeries items={seriesItems} noPhoto={noPhoto} /> : null}

      {readyCount === 0 ? (
        <EmptyState icon={<IconSend />} title="Aucune annonce prête">
          Une annonce est prête quand elle a un titre, un prix, une catégorie, un état et une photo du vêtement en entier. Une fiche que tu enregistres est validée telle quelle. Les autres peuvent quand même partir en brouillon sur Vinted, avec le bouton ci-dessus.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {plan.days
            .filter((d) => d.items.length > 0 || d.isToday)
            .map((d) => (
              <Card key={d.date} className={d.isToday ? "border-pin" : undefined}>
                <CardTitle aside={d.items.length ? `${plural(d.items.length, "annonce(s)")} à ${hour}` : undefined}>
                  {d.isToday ? "Aujourd’hui" : WEEKDAYS[d.weekday].replace(/^./, (c) => c.toUpperCase())}{" "}
                  <span className="font-normal text-subtle">{dayFmt.format(new Date(`${d.date}T12:00:00Z`))}</span>
                </CardTitle>
                {d.items.length === 0 ? (
                  <p className="m-0 text-sm text-subtle">{d.capacity === 0 ? "Le rythme du jour est atteint. Bravo." : "Rien de prévu."}</p>
                ) : (
                  <PlanList items={d.items} />
                )}
              </Card>
            ))}
          {plan.later.length ? (
            <Card>
              <CardTitle aside={`${plural(plan.later.length, "annonce(s)")}`}>Plus tard</CardTitle>
              <PlanList items={plan.later} />
            </Card>
          ) : null}
        </div>
      )}

      {notReady.length ? (
        <Card>
          <CardTitle aside="tu peux quand même les mettre en brouillon ci-dessus">Pas encore prêtes</CardTitle>
          <MarkAllReady
            ids={notReady.filter((i) => i.missing.every((m) => m === "photos à compléter")).map((i) => i.id)}
            others={notReady.filter((i) => i.missing.some((m) => m !== "photos à compléter")).length}
          />
          <ul className="m-0 flex list-none flex-col p-0">
            {notReady.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2 last:border-0">
                <Link href={`/articles/${i.code}/modifier`} className="flex flex-1 items-center gap-3 no-underline">
                  <span className="font-mono text-xs whitespace-nowrap text-subtle">{i.code}</span>
                  <span className="text-sm font-[550]">{i.title ?? "Sans titre"}</span>
                </Link>
                {i.missing.some((m) => m !== "photos à compléter") ? (
                  <span className="text-xs text-warn-ink">manque : {i.missing.filter((m) => m !== "photos à compléter").join(", ")}</span>
                ) : null}
                <PhotosToggle code={i.code} />
                {i.photoNote ? (
                  <div className="basis-full">
                    <PhotoCheckNote itemId={i.id} sentence={i.photoNote} compact />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <p className="m-0 text-xs text-subtle">
        Pli ne publie rien à votre place : il vous dit quoi publier et quand. Publier chaque jour un peu, plutôt que tout d’un coup, garde votre dressing en haut des
        résultats. Vos conseils parlent de 6 à 10 annonces par jour ; réglez le rythme ci-dessus.
      </p>
    </div>
  );
}

function PlanList({ items }: { items: PlanItem[] }) {
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {items.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2 last:border-0">
          {i.thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={i.thumbUrl} alt="" className="h-11 w-11 shrink-0 rounded-sm object-cover" />
          ) : (
            <span className="h-11 w-11 shrink-0 rounded-sm bg-sunken" />
          )}
          <Link href={`/articles/${i.code}`} className="flex min-w-0 flex-1 flex-col no-underline">
            <span className="truncate text-sm font-[550]">{i.title}</span>
            <span className="font-mono text-xs whitespace-nowrap text-subtle">
              {i.code} · {formatCents(i.priceCents)}
            </span>
          </Link>
          <DraftBadge code={i.code} />
          <PhotosToggle code={i.code} />
          {i.mainPhoto ? <MainPhotoOffer photo={i.mainPhoto} compact /> : null}
          <StepButtons itemId={i.id} status={i.status} priceCents={i.priceCents} compact />
        </li>
      ))}
    </ul>
  );
}
