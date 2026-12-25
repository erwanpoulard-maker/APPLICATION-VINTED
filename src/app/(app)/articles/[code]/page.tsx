import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { ItemAdvice } from "./item-advice";
import { getItemByCode, getItemNeighbours, getTextTemplates, listUnsortedPhotos } from "@/lib/data/queries";
import { CONDITION_LABELS, displayStatus, STATUS_STYLES } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import Link from "next/link";
import { resolveCategory } from "@/lib/catalog/vinted";
import { splitColors } from "@/lib/catalog/attributes";
import { ItemPhotos } from "./item-photos";
import { cn } from "@/components/ui/cn";
import { DetourageAuto } from "@/components/revers/detourage-auto";
import { champDe, teinte } from "@/lib/revers/champs";
import { ETAPES, etapeDe } from "@/lib/revers/etapes";
import { nomBac } from "@/lib/revers/piece";
import { Action } from "./action";
import { CopyAll, CopyBlock } from "./copy-block";
import { Prix, PrixDeLaFiche } from "./prix";
import { Scene } from "./scene";
import { Benefice, BeneficePrevu } from "./benefice";
import { fraisHabituels } from "@/lib/data/frais";
import { getMinMarginCents } from "@/lib/data/pricing-settings";
import { listingTexts } from "@/lib/text/item-text";
import { extensionListingFor } from "@/lib/extension/item-listing";
import { SendToVinted } from "./send-to-vinted";
import { ItemShop } from "./item-shop";
import { LabelLink } from "./label-link";
import { DuplicateButton } from "./duplicate-button";
import { MainPhotoOffer } from "../main-photo-offer";
import { createClient } from "@/lib/supabase/server";
import { jeanAudience, loadSizeGuides, sizingForItem } from "@/lib/sizing/for-item";
import { SizeAdvice } from "./size-advice";
import { TemplateChooser } from "./template-chooser";
import { SimilarItems } from "./similar-items";
import { getSimilarItems } from "@/lib/data/publishing";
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
  achat: "Prix d’achat",
  estimation: "Prix fixé",
  mise_en_ligne: "Prix de mise en ligne",
  baisse: "Prix baissé",
  hausse: "Prix monté",
  offre_acceptee: "Offre acceptée",
  vente: "Vendu",
};

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });

export default function ItemPage({ params }: PageProps<"/articles/[code]">) {
  return (
    <Suspense fallback={<div className="rv-fiche rv-plein"><div className="rv-scene bg-placeholder!" /></div>}>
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
  const forVinted = extensionListingFor(data, templates);
  const [neighbours, minMargin, sizing, similar, readiness, frais] = await Promise.all([
    getItemNeighbours(item.item_number),
    getMinMarginCents(),
    jeanSizing(item, measures),
    getSimilarItems(item.id),
    itemReadiness(item.id, item.status),
    fraisHabituels(),
  ]);
  const status = displayStatus(readyStatus(item.status, readiness ?? undefined), reminders.some((r) => new Date(r.due_at) <= new Date()));
  const toFill = (readiness?.missing ?? []).filter((m) => m !== "photos à compléter");

  const piece = {
    champ: champDe(item.item_number, item.color),
    img: data.cutUrl ?? photos[0]?.displayUrl ?? null,
  };
  const principale = photos[0];
  const aDetourer = !data.cutUrl && principale?.displayPath && principale.originalUrl ? { displayPath: principale.displayPath, url: principale.originalUrl } : null;
  // Points de contrôle notés à la création depuis « Trouver des produits » (effacer la note les retire).
  const toVerify = CREATION_STATUSES.includes(item.status) && item.notes?.startsWith("À vérifier :") ? item.notes.split("\n").slice(1).filter(Boolean) : [];
  const etape = etapeDe(readyStatus(item.status, readiness ?? undefined));
  const modifier = `/articles/${item.code}/modifier`;
  const bac = nomBac(item.storage_location);

  return (
    <PrixDeLaFiche initial={item.current_price_cents}>
      <SheetKeys prev={neighbours.prev} next={neighbours.next} />
      <div className="rv-fiche rv-plein">
        <Scene
          titre={item.title ?? "Sans titre"}
          champ={piece.champ}
          img={piece.img}
          decoupe={!!data.cutUrl}
          photos={photos.map((p) => ({ id: p.id, display: p.displayUrl, thumb: p.thumbUrl }))}
          prev={neighbours.prev}
          next={neighbours.next}
        />
        <div className="rv-papier">
          <div className="rv-fil">
            <span className={cn("rv-etat rv-revers", etape !== "finir" && "rv-plie")} style={teinte(piece.champ)}>
              {etape === "vente" ? STATUS_STYLES[status].label : status === "expedie" ? "Expédié" : ETAPES.find((e) => e.cle === etape)!.un}
            </span>
            <span className="rv-num">{item.code}</span>
            {bac ? <span>Bac {bac}</span> : null}
            <Suspense fallback={null}>
              <ItemShop itemId={item.id} />
            </Suspense>
          </div>
          <h1>{item.title ?? "Sans titre"}</h1>
          {toVerify.length ? (
            <div className="mt-5 bg-jaune px-5 py-4 text-ink">
              <b>À vérifier avant de publier</b>
              <ul className="m-0 mt-1.5 flex flex-col gap-1 pl-5">
                {toVerify.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {readiness?.photoNote ? (
            <div className="mt-5">
              <PhotoCheckNote itemId={item.id} sentence={readiness.photoNote} />
            </div>
          ) : null}

          {data.sale && etape === "vendu" ? (
            <section id="benefice" className="scroll-mt-[calc(var(--bar)+8px)]">
              <h2>Bénéfice</h2>
              <Benefice
                key={`${data.sale.sale_price_cents}-${item.purchase_price_cents}-${data.sale.fees_cents}-${data.sale.shipping_cents}`}
                itemId={item.id}
                vente={{ saleCents: data.sale.sale_price_cents, purchaseCents: item.purchase_price_cents, feesCents: data.sale.fees_cents, shippingCents: data.sale.shipping_cents }}
              />
            </section>
          ) : (
            <section>
              <h2>Prix</h2>
              {item.current_price_cents ? (
                <>
                  <Prix
                    itemId={item.id}
                    enVente={etape === "vente"}
                    levels={{
                      listed: item.current_price_cents,
                      target: item.target_price_cents ?? null,
                      floor: item.floor_price_cents ?? null,
                      purchase: item.purchase_price_cents,
                      minMargin,
                    }}
                  />
                  <BeneficePrevu key={item.purchase_price_cents} itemId={item.id} purchaseCents={item.purchase_price_cents} feesCents={frais} />
                </>
              ) : (
                <p className="mt-2.5">
                  Pas encore de prix.{" "}
                  <Link href={etape === "finir" ? `/articles/finir?d=${encodeURIComponent(item.code)}` : `${modifier}#prix`} className="rv-lien">
                    Fixer le prix
                  </Link>
                </p>
              )}
            </section>
          )}

          <section id="vinted" className="scroll-mt-[calc(var(--bar)+8px)]">
            <h2>Sur Vinted</h2>
            <div className="mt-3.5 flex flex-col gap-4">
              {data.retouchReady && principale?.displayPath ? (
                <MainPhotoOffer
                  photo={{ id: principale.id, name: principale.name, displayPath: principale.displayPath, originalUrl: principale.originalUrl, retouch: principale.retouch }}
                />
              ) : null}
              <SendToVinted itemId={item.id} canMarkOnSale={CREATION_STATUSES.includes(item.status)} listing={forVinted!.listing} photoUrls={forVinted!.photoUrls} />
              {item.label_path ? <LabelLink path={item.label_path} savedAt={item.label_saved_at} /> : null}
            </div>
          </section>

          <section>
            <h2>
              Annonce
              <CopyAll title={title} description={description} />
            </h2>
            <div className="mt-3 flex flex-col gap-4">
              <CopyBlock label={`Titre, ${title.length} caractères`} text={title || "Complétez la fiche pour générer le titre."} />
              <CopyBlock label={generated ? "Description, écrite avec votre modèle" : "Description"} text={description} multiline />
              {measures.length === 0 ? (
                <p className="m-0 text-sm text-subtle">
                  Sans mesures, l’annonce ne donne pas les dimensions. <Link href={modifier}>Ajouter des mesures</Link>
                </p>
              ) : null}
              <TemplateChooser
                itemId={item.id}
                chosenId={item.listing_template_id ?? null}
                usedName={template?.name ?? null}
                templates={templates.custom.map((t) => ({ id: t.id, name: t.name }))}
                hasSavedDescription={!generated}
              />
              <details>
                <summary className="w-fit cursor-pointer text-sm font-bold">Aussi sur Leboncoin ?</summary>
                <div className="mt-3">
                  <CopyBlock
                    label="Titre, description et prix, prêts à coller"
                    text={[title.slice(0, 100), "", description, "", item.current_price_cents != null ? `Prix : ${formatCents(item.current_price_cents)}` : null].filter((l) => l != null).join("\n")}
                    multiline
                  />
                  <p className="m-0 mt-2 text-sm text-subtle">Quand il se vend d’un côté, pensez à retirer l’annonce de l’autre.</p>
                </div>
              </details>
            </div>
          </section>

          <section>
            <h2>
              Détails
              <Link href={modifier} className="rv-lien text-sm">
                Modifier
              </Link>
            </h2>
            <dl className="rv-infos">
              <Info nom="Marque" valeur={item.brands?.name} lien={modifier} />
              <Info nom="Taille" valeur={item.size_label} lien={modifier} />
              <Info nom="État" valeur={item.condition ? CONDITION_LABELS[item.condition] : null} lien={modifier} />
              <Info nom="Couleur" valeur={splitColors(item.color).join(", ") || null} lien={modifier} />
              <Info nom="Bac" valeur={bac} lien={modifier} />
              <Info nom="Acheté" valeur={item.purchase_price_cents != null ? formatCents(item.purchase_price_cents) : null} sinon="non noté" lien={modifier} />
              <Info nom="Matière" valeur={item.material} sinon="non notée" lien={modifier} grand />
              <Info nom="Catégorie" valeur={resolveCategory(item.categories?.key)?.path ?? item.categories?.vinted_path ?? item.categories?.name} lien={modifier} grand />
              <Info nom="Défauts" valeur={defects.length ? defects.join(", ") : "aucun"} lien={modifier} grand />
              {measures.map((m) => (
                <Info key={m.label} nom={m.label} valeur={`${String(m.valueCm).replace(".", ",")} cm`} lien={modifier} />
              ))}
            </dl>
            {sizing ? (
              <div className="mt-5 bg-sunken p-4">
                <SizeAdvice itemId={item.id} sizing={sizing} modelInTitle={!!sizing.estimate.model && new RegExp(`\\b${sizing.estimate.model.model}\\b`).test(item.title ?? "")} />
              </div>
            ) : null}
          </section>

          <section>
            <h2>
              Photos
              {photos.length > 1 ? <span className="text-sm font-normal text-subtle">La première est la photo principale</span> : null}
            </h2>
            <div className="mt-3.5 flex flex-col gap-3">
              <ItemPhotos itemId={item.id} photos={photos} loose={loose ?? []} retouchReady={data.retouchReady} cut={!!data.cutUrl} />
              {readiness?.photoCheck?.forced ? <PhotoCheckNote itemId={item.id} sentence="" forced /> : null}
            </div>
          </section>

          <SimilarItems items={similar} />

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

          <section>
            <h2>Historique</h2>
            <ul className="m-0 mt-2 flex list-none flex-col p-0">
              {suivi(item, prices, history).map((l) => (
                <li key={l.id} className="flex gap-4 border-b border-line py-2.5 last:border-0">
                  <span className="rv-num w-[86px] shrink-0 text-subtle">{dateFmt.format(new Date(l.date))}</span>
                  <span>{l.texte}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <DuplicateButton itemId={item.id} code={item.code} />
            </div>
          </section>

          <Action code={item.code} statut={readyStatus(item.status, readiness ?? undefined)} manque={toFill} article={{ id: item.id, titre: item.title ?? "Sans titre", prix: item.current_price_cents, ...piece }} />
        </div>
      </div>
      <DetourageAuto photos={[aDetourer]} />
    </PrixDeLaFiche>
  );
}

function Info({ nom, valeur, sinon = "à remplir", lien, grand }: { nom: string; valeur: string | null | undefined; sinon?: string; lien: string; grand?: boolean }) {
  return (
    <div className={cn(grand && "rv-grand", !valeur && sinon === "à remplir" && "rv-manque")}>
      <dt>{nom}</dt>
      <dd>{valeur || (sinon === "à remplir" ? <Link href={lien}>{sinon}</Link> : <span className="font-normal text-subtle">{sinon}</span>)}</dd>
    </div>
  );
}

/** Prix et étapes mêlés, du plus récent au plus ancien. */
function suivi(
  item: { created_at: string; purchase_price_cents: number | null },
  prices: { id: number; effective_at: string; kind: string; price_cents: number }[],
  history: { id: number; changed_at: string; from_status: ItemStatus | null; to_status: ItemStatus }[],
): { id: string; date: string; texte: string }[] {
  const lignes = [
    ...prices.map((p) => ({ id: `p${p.id}`, date: p.effective_at, texte: `${PRICE_KIND[p.kind] ?? p.kind} : ${formatCents(p.price_cents)}` })),
    ...history.map((h) => ({ id: `h${h.id}`, date: h.changed_at, texte: h.from_status ? `Passé en « ${STATUS_STYLES[h.to_status].label} »` : "Article créé" })),
  ];
  if (item.purchase_price_cents != null && !prices.some((p) => p.kind === "achat"))
    lignes.push({ id: "achat", date: item.created_at, texte: `Prix d’achat : ${formatCents(item.purchase_price_cents)}` });
  return lignes.sort((a, b) => b.date.localeCompare(a.date));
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
