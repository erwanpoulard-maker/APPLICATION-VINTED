import { Suspense } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DraftBadge } from "@/components/extension/draft-badge";
import { DetourageAuto } from "@/components/revers/detourage-auto";
import { Vetement } from "@/components/revers/vetement";
import { getPublishPlan, type PlanItem } from "@/lib/data/publishing";
import { listItems } from "@/lib/data/queries";
import { WEEKDAYS } from "@/lib/domain/publish-plan";
import { formatCents } from "@/lib/money";
import { teinte } from "@/lib/revers/champs";
import { pieceDe, type Piece } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { PhotoCheckNote } from "../articles/photo-check-note";
import { StepButtons } from "../articles/step-buttons";
import { MainPhotoOffer } from "../articles/main-photo-offer";
import { PhotosToggle } from "./photos-toggle";
import { MarkAllReady } from "./mark-all-ready";
import { PublishSettingsForm } from "./publish-settings-form";
import { DraftSeries } from "./draft-series";

export const metadata = { title: "Envoyer sur Vinted" };

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const majuscule = (m: string) => m.replace(/^./, (c) => c.toUpperCase());
/** « photos à compléter » est un conseil, pas un blocage : il a sa propre ligne. */
const bloque = (m: string[]) => m.filter((x) => x !== "photos à compléter");

export default function PublicationPage() {
  return (
    <Suspense fallback={<div className="rv-envoi rv-plein bg-placeholder!" aria-hidden="true" />}>
      <Plan />
    </Suspense>
  );
}

async function Plan() {
  const [data, rows] = await Promise.all([getPublishPlan(), listItems()]);
  if (!data) return <EmptyState title="Base de données non branchée" />;
  const { settings, plan, notReady, publishedToday, readyCount } = data;
  const pieces = new Map((rows ?? []).map((r) => [r.id, pieceDe(r)]));
  const versSerie = (i: PlanItem, missing?: string[]) => {
    const p = pieces.get(i.id);
    if (!p) return [];
    const { id, code, numero, titre, taille, prix, champ, img, aDetourer } = p;
    return [{ id, code, numero, titre, taille, prix, champ, img, aDetourer, missing }];
  };
  // Les prêtes d'abord, puis les incomplètes : elles partent quand même, Vinted garde un brouillon à finir.
  // Seule exception : sans aucune photo, Vinted n'enregistre pas l'annonce.
  const serie = [
    ...[...plan.days.flatMap((d) => d.items), ...plan.later].flatMap((i) => versSerie(i)),
    ...notReady.filter((i) => !i.missing.includes("photos")).flatMap((i) => versSerie(i, bloque(i.missing))),
  ];
  const noPhoto = notReady.filter((i) => i.missing.includes("photos")).length;
  const hour = settings.publish.time.replace(":", " h ").replace(/ 00$/, "");
  const seulementPhotos = notReady.filter((i) => bloque(i.missing).length === 0);
  const aFinir = notReady.filter((i) => bloque(i.missing).length > 0);

  return (
    <>
      {serie.length ? (
        <DraftSeries items={serie} noPhoto={noPhoto} />
      ) : (
        <div className="rv-plein">
          <EmptyState title="Rien à envoyer" action={<ButtonLink href="/importer" variant="primary">Importer des photos</ButtonLink>}>
            Tous vos articles sont déjà en vente ou vendus. Une nouvelle séance remplira la file.
          </EmptyState>
        </div>
      )}

      <section className="rv-page rv-plein">
        <div className="rv-carte">
          <h2 className="rv-h2">Votre rythme</h2>
          <p className="rv-soush">
            {plural(readyCount, "annonce(s) prête(s)")}, {plural(publishedToday, "publiée(s)")} aujourd’hui. Un peu chaque jour garde votre dressing en haut des résultats.
          </p>
          <PublishSettingsForm initial={settings.publish} dbReady={settings.dbReady} />
        </div>

        {readyCount ? (
          <div className="rv-jours">
            {plan.days
              .filter((d) => d.items.length > 0 || d.isToday)
              .map((d) => (
                <div key={d.date} className="rv-carte" data-auj={d.isToday || undefined}>
                  <h2 className="rv-h2">{d.isToday ? "Aujourd’hui" : majuscule(WEEKDAYS[d.weekday])}</h2>
                  <p className="rv-soush">
                    {dayFmt.format(new Date(`${d.date}T12:00:00Z`))}
                    {d.items.length ? `, à ${hour}` : ""}
                  </p>
                  {d.items.length ? <PlanList items={d.items} pieces={pieces} /> : <p className="m-0">{d.capacity === 0 ? "Le rythme du jour est atteint. Bravo." : "Rien de prévu."}</p>}
                </div>
              ))}
            {plan.later.length ? (
              <div className="rv-carte">
                <h2 className="rv-h2">Plus tard</h2>
                <p className="rv-soush">{plural(plan.later.length, "annonce(s)")}</p>
                <PlanList items={plan.later} pieces={pieces} />
              </div>
            ) : null}
          </div>
        ) : null}

        {aFinir.length ? (
          <div className="rv-appel" style={teinte("jaune")}>
            <div>
              <h2>{plural(aFinir.length, "article(s)")} à finir</h2>
              <p>Une taille, un prix ou une catégorie manque encore. Remplissez-les dans le tableau, quand vous voulez.</p>
            </div>
            <ButtonLink href="/articles?etape=finir&vue=tableau" variant="primary" className="rv-noir">
              Ouvrir le tableau
            </ButtonLink>
          </div>
        ) : null}

        {seulementPhotos.length ? (
          <div className="rv-carte">
            <h2 className="rv-h2">Il manque peut-être une photo</h2>
            <MarkAllReady ids={seulementPhotos.map((i) => i.id)} />
            <ul className="rv-planlist">
              {seulementPhotos.map((i) => (
                <li key={i.id}>
                  <Ligne item={i} piece={pieces.get(i.id)} />
                  <PhotosToggle code={i.code} />
                  {i.photoNote ? (
                    <div className="basis-full">
                      <PhotoCheckNote itemId={i.id} sentence={i.photoNote} compact />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      <DetourageAuto photos={serie.map((p) => p.aDetourer)} />
    </>
  );
}

function Ligne({ item: i, piece }: { item: PlanItem; piece?: Piece }) {
  return (
    <Link href={`/articles/${i.code}`} className="rv-ligne">
      <span className="rv-c" style={teinte(piece?.champ ?? "ciel")}>
        <Vetement piece={piece ?? { img: i.thumbUrl, aDetourer: null }} />
      </span>
      <span className="rv-n">
        {i.title ?? "Sans titre"}
        <small>{[piece?.numero && `N° ${piece.numero}`, i.priceCents ? formatCents(i.priceCents, { round: true }) : null].filter(Boolean).join(", ")}</small>
      </span>
    </Link>
  );
}

function PlanList({ items, pieces }: { items: PlanItem[]; pieces: Map<string, Piece> }) {
  return (
    <ul className="rv-planlist">
      {items.map((i) => (
        <li key={i.id}>
          <Ligne item={i} piece={pieces.get(i.id)} />
          <DraftBadge code={i.code} />
          <span className="rv-gestes">
            {i.mainPhoto ? <MainPhotoOffer photo={i.mainPhoto} compact /> : null}
            <PhotosToggle code={i.code} />
            <StepButtons itemId={i.id} status={i.status} priceCents={i.priceCents} compact muted />
          </span>
        </li>
      ))}
    </ul>
  );
}
