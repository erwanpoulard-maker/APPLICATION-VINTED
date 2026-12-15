import { plural } from "@/lib/text/plural";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { ItemAdvice } from "./item-advice";
import { getItemByCode, getItemNeighbours, getTextTemplates, listUnsortedPhotos } from "@/lib/data/queries";
import { CONDITION_LABELS, displayStatus, STATUS_STYLES } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import Link from "next/link";
import { splitColors } from "@/lib/catalog/attributes";
import { resolveCategory } from "@/lib/catalog/vinted";
import { ItemPhotos } from "./item-photos";
import { CopyBlock } from "./copy-block";
import { OfferCalculator } from "./offer-calculator";
import { getMinMarginCents } from "@/lib/data/pricing-settings";
import { ButtonLink } from "@/components/ui/button";
import { listingTexts } from "@/lib/text/item-text";
import { toExtensionListing } from "@/lib/extension/listing";
import { SendToVinted } from "./send-to-vinted";
import { DuplicateButton } from "./duplicate-button";
import { MainPhotoOffer } from "../main-photo-offer";
import { createClient } from "@/lib/supabase/server";
import { jeanAudience, loadSizeGuides, sizingForItem } from "@/lib/sizing/for-item";
import { SizeAdvice } from "./size-advice";
import { StepButtons } from "../step-buttons";
import { TemplateChooser } from "./template-chooser";
import { SimilarItems } from "./similar-items";
import { ReplyBox } from "./reply-box";
import { getSimilarItems } from "@/lib/data/publishing";
import { fillReplies } from "@/lib/data/item-replies";
import { similarMessage } from "@/lib/domain/similar";
import { CREATION_STATUSES, getReadiness, readyStatus } from "@/lib/data/readiness";
import type { ItemStatus } from "@/lib/domain/status";
import { PhotoCheckNote } from "../photo-check-note";
import { SheetKeys } from "./sheet-keys";

export const metadata = { title: "Fiche article" };

/** Ce qui manque pour publier (et photos à compléter) : seulement tant que l'article n'est pas en vente. */
async function itemReadiness(itemId: string, status: ItemStatus) {
  if (!CREATION_STATUSES.includes(status)) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  return (await getReadiness(supabase, [itemId])).get(itemId) ?? null;
}

const PRICE_KIND: Record<string, string> = {
  achat: "achat",
  estimation: "estimation",
  mise_en_ligne: "mise en ligne",
  baisse: "baisse",
  hausse: "hausse",
  offre_acceptee: "offre acceptée",
  vente: "vente",
};

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });

export default function ItemPage({ params }: PageProps<"/articles/[code]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px]" />}>
      <ItemSheet params={params} />
    </Suspense>
  );
}

async function ItemSheet({ params }: { params: PageProps<"/articles/[code]">["params"] }) {
  const { code } = await params;
  const [data, loose, templates] = await Promise.all([getItemByCode(decodeURIComponent(code)), listUnsortedPhotos(), getTextTemplates()]);
  if (data === null) {
    return (
      <EmptyState title="Base de données non branchée">
        La fiche s’affichera ici dès que Supabase sera configuré (voir le README).
      </EmptyState>
    );
  }
  if (!data.item) notFound();

  const { item, measures, prices, history, reminders, photos, defects } = data;
  const { title, description, generated, template } = listingTexts(data, templates);
  const [neighbours, minMargin, sizing, similar, readiness] = await Promise.all([
    getItemNeighbours(item.item_number),
    getMinMarginCents(),
    jeanSizing(item, measures),
    getSimilarItems(item.id),
    itemReadiness(item.id, item.status),
  ]);
  const status = displayStatus(readyStatus(item.status, readiness ?? undefined), reminders.some((r) => new Date(r.due_at) <= new Date()));
  const toFill = (readiness?.missing ?? []).filter((m) => m !== "photos à compléter");
  const replies = await fillReplies(data, similarMessage(similar));

  return (
    <>
      <section className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5">
          <span className="font-mono text-[13px] text-subtle">
            N° {item.code} · ajouté le {dateFmt.format(new Date(item.created_at))}
          </span>
          <h1 className="m-0 text-[28px] font-[650] tracking-[-0.025em]">{item.title ?? "Sans titre"}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <StatusBadge status={status} />
            <StepButtons itemId={item.id} status={item.status} priceCents={item.current_price_cents} muted={toFill.length > 0} />
            {toFill.length ? (
              <Link href={`/articles/${item.code}/modifier`} className="text-[13px] text-subtle underline hover:text-ink">
                Pour publier, il manque : {toFill.join(", ")}
              </Link>
            ) : null}
          </div>
        </div>

        <div className="mb-0.5 ml-auto flex flex-wrap gap-2">
          <SheetKeys prev={neighbours.prev} next={neighbours.next} />
          {neighbours.prev ? <ButtonLink href={`/articles/${neighbours.prev}`}>← {neighbours.prev}</ButtonLink> : null}
          {neighbours.next ? <ButtonLink href={`/articles/${neighbours.next}`}>{neighbours.next} →</ButtonLink> : null}
          <DuplicateButton itemId={item.id} code={item.code} />
          <ButtonLink href={`/articles/${item.code}/modifier`} variant="primary">
            Modifier la fiche
          </ButtonLink>
        </div>
      </section>

      <section className="flex flex-wrap gap-4">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
          <Card>
            <CardTitle aside={photos.length ? `${plural(photos.length, "photo(s)")} · la première est la photo principale · survolez une photo pour la déplacer` : undefined}>
              Photos
            </CardTitle>
            {readiness?.photoNote ? (
              <div className="mb-3">
                <PhotoCheckNote itemId={item.id} sentence={readiness.photoNote} />
              </div>
            ) : null}
            <ItemPhotos itemId={item.id} photos={photos} loose={loose ?? []} retouchReady={data.retouchReady} />
            {readiness?.photoCheck?.forced ? (
              <div className="mt-2">
                <PhotoCheckNote itemId={item.id} sentence="" forced />
              </div>
            ) : null}
          </Card>

          <Card>
            <CardTitle aside={<Link href="/reglages#modeles">modifier le modèle</Link>}>Annonce prête à copier</CardTitle>
            <div className="flex flex-col gap-3">
              {data.retouchReady && photos[0]?.displayPath ? (
                <MainPhotoOffer
                  photo={{ id: photos[0].id, name: photos[0].name, displayPath: photos[0].displayPath, originalUrl: photos[0].originalUrl, retouch: photos[0].retouch }}
                />
              ) : null}
              <SendToVinted
                itemId={item.id}
                canMarkOnSale={CREATION_STATUSES.includes(item.status)}
                listing={toExtensionListing({
                  code: item.code,
                  title,
                  description,
                  priceCents: item.current_price_cents,
                  brand: item.brands?.name,
                  size: item.size_label,
                  // Chemin lu dans le catalogue actuel (celui gardé en base peut dater d’avant une mise à jour).
                  category: resolveCategory(item.categories?.key)?.path ?? item.categories?.vinted_path ?? item.categories?.name,
                  color: item.color,
                  colors: splitColors(item.color),
                  condition: item.condition ? CONDITION_LABELS[item.condition] : null,
                  material: item.material,
                })}
                photoUrls={photos.flatMap((p) => (p.displayUrl ? [p.displayUrl] : []))}
              />
              <TemplateChooser
                itemId={item.id}
                chosenId={item.listing_template_id ?? null}
                usedName={template?.name ?? null}
                templates={templates.custom.map((t) => ({ id: t.id, name: t.name }))}
                hasSavedDescription={!generated}
              />
              <CopyBlock label={`Titre · ${title.length} caractères`} text={title || "Complétez la fiche pour générer le titre."} />
              <CopyBlock label={generated ? "Description (écrite avec votre modèle)" : "Description"} text={description} multiline />
              <details className="text-sm">
                <summary className="cursor-pointer text-xs font-[550] text-subtle">Aussi sur Leboncoin ? Le texte prêt à coller</summary>
                <div className="mt-2">
                  <CopyBlock
                    label="Pour Leboncoin : titre, puis description et prix"
                    text={[title.slice(0, 100), "", description, "", item.current_price_cents != null ? `Prix : ${formatCents(item.current_price_cents)}` : null].filter((l) => l != null).join("\n")}
                    multiline
                  />
                  <p className="m-0 mt-1 text-xs text-subtle">Quand il se vend d’un côté, pense à retirer l’annonce de l’autre.</p>
                </div>
              </details>
              {measures.length === 0 ? (
                <p className="m-0 text-xs text-subtle">
                  Pas de mesures saisies : la partie dimensions n’apparaît pas.{" "}
                  <Link href={`/articles/${item.code}/modifier`}>Ajouter des mesures</Link>
                </p>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardTitle aside={<Link href="/messages#reponses">modifier les réponses</Link>}>Répondre à un acheteur</CardTitle>
            <ReplyBox
              itemId={item.id}
              replies={replies.map(({ key, label, text }) => ({ key, label, text }))}
              context={{
                itemId: item.id,
                code: item.code,
                title: item.title,
                levels: item.current_price_cents
                  ? { listed: item.current_price_cents, target: item.target_price_cents ?? null, floor: item.floor_price_cents ?? null, purchase: item.purchase_price_cents, minMargin }
                  : null,
                replies: replies.map(({ key, label, text }) => ({ key, label, text })),
              }}
            />
          </Card>

          <SimilarItems items={similar} />
        </div>

        <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
          <Card>
            <CardTitle>Caractéristiques</CardTitle>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <Row label="Catégorie" value={item.categories?.vinted_path ?? item.categories?.name} />
              <Row label="Marque" value={item.brands?.name} />
              <Row label="Taille" value={item.size_label} />
              <Row label="Matière" value={item.material} />
              <Row label="Couleur" value={splitColors(item.color).join(", ") || null} />
              <Row label="État" value={item.condition ? CONDITION_LABELS[item.condition] : null} />
              <Row label="Emplacement" value={item.storage_location} />
              <Row label="Défauts" value={defects.length ? defects.join(", ") : "aucun"} />
            </dl>
          </Card>

          {sizing ? (
            <Card>
              <CardTitle aside="barème des jeans, rangé en base">Taille d’après les mesures</CardTitle>
              <SizeAdvice itemId={item.id} sizing={sizing} modelInTitle={!!sizing.estimate.model && new RegExp(`\\b${sizing.estimate.model.model}\\b`).test(item.title ?? "")} />
            </Card>
          ) : null}

          <Card>
            <CardTitle>Mesures</CardTitle>
            {measures.length === 0 ? (
              <p className="m-0 text-sm text-subtle">Aucune mesure saisie. Les mesures attendues dépendent de la catégorie.</p>
            ) : (
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                {measures.map((m) => (
                  <Row key={m.label} label={m.label} value={`${m.valueCm} cm`} />
                ))}
              </dl>
            )}
          </Card>

          <Card>
            <CardTitle>Prix et offres</CardTitle>
            {item.current_price_cents ? (
              <OfferCalculator
                levels={{
                  listed: item.current_price_cents,
                  target: item.target_price_cents ?? null,
                  floor: item.floor_price_cents ?? null,
                  purchase: item.purchase_price_cents,
                  minMargin,
                }}
              />
            ) : (
              <p className="m-0 text-sm text-subtle">
                Pas encore de prix. <Link href={`/articles/${item.code}/modifier`}>Fixer les prix</Link>
              </p>
            )}
            <ul className="m-0 mt-4 flex list-none flex-col gap-1.5 p-0 text-sm text-muted">
              {prices.map((p) => (
                <li key={p.id}>
                  {dateFmt.format(new Date(p.effective_at))} · {PRICE_KIND[p.kind] ?? p.kind} {formatCents(p.price_cents)}
                </li>
              ))}
              {item.purchase_price_cents != null && !prices.some((p) => p.kind === "achat") ? (
                <li>Prix d’achat {formatCents(item.purchase_price_cents)}</li>
              ) : null}
            </ul>
          </Card>

          <Card>
            <CardTitle>Historique</CardTitle>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-muted">
              {history.map((h) => (
                <li key={h.id}>
                  {dateFmt.format(new Date(h.changed_at))} ·{" "}
                  {h.from_status ? `passé de « ${STATUS_STYLES[h.from_status].label} » à « ${STATUS_STYLES[h.to_status].label} »` : "article créé"}
                </li>
              ))}
            </ul>
          </Card>

          <Suspense fallback={null}>
            <ItemAdvice
              input={{
                category: item.categories?.vinted_path ?? item.categories?.name,
                title: item.title,
                material: item.material,
                condition: item.condition,
                defects,
                hasPrice: item.current_price_cents != null,
              }}
            />
          </Suspense>
        </div>
      </section>
    </>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <>
      <dt className="text-subtle">{label}</dt>
      <dd className="m-0 font-[550]">{value || <span className="font-normal text-subtle">à compléter</span>}</dd>
    </>
  );
}

/** Jeans uniquement : taille W/L/FR déduite des mesures, si le barème est installé. */
async function jeanSizing(
  item: { size_label: string | null; brands: { name: string } | null; categories: { key: string | null } | null },
  measures: { key: string; valueCm: number }[],
) {
  if (!jeanAudience(item.categories?.key) || measures.length === 0) return null;
  const supabase = await createClient();
  const guides = supabase ? await loadSizeGuides(supabase) : null;
  if (!guides?.length) return null;
  return sizingForItem(
    guides,
    { categoryKey: item.categories?.key, brand: item.brands?.name, sizeLabel: item.size_label },
    Object.fromEntries(measures.map((m) => [m.key, m.valueCm])),
  );
}
