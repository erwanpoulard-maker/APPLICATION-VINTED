import Link from "next/link";
import { splitColors } from "@/lib/catalog/attributes";
import { ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { getItemByCode, getTextTemplates } from "@/lib/data/queries";
import { CONDITION_LABELS, displayStatus } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import { listingTexts } from "@/lib/text/item-text";
import { CopyBlock } from "../[code]/copy-block";
import { PanelKeys } from "./panel-keys";
import { PanelPhotos } from "./panel-photos";
import { StepButtons } from "../step-buttons";
import { createClient } from "@/lib/supabase/server";
import { CREATION_STATUSES, getReadiness, readyStatus } from "@/lib/data/readiness";

/**
 * Panneau latéral de la liste : l'article ouvert, ses photos, son annonce
 * prête à copier, et précédent / suivant pour enchaîner sans revenir en arrière.
 */
export async function ItemPanel({
  code,
  hrefFor,
  closeHref,
  prev,
  next,
  position,
}: {
  code: string;
  hrefFor: (code: string) => string;
  closeHref: string;
  prev?: string;
  next?: string;
  position: string;
}) {
  const [data, templates] = await Promise.all([getItemByCode(code), getTextTemplates()]);
  if (!data?.item) return null;
  const { item, photos, defects, measures, reminders } = data;
  const { title, description } = listingTexts(data, templates);
  const supabase = await createClient();
  const readiness = supabase && CREATION_STATUSES.includes(item.status) ? (await getReadiness(supabase, [item.id])).get(item.id) : undefined;
  const toFill = (readiness?.missing ?? []).filter((m) => m !== "photos à compléter");
  const here = hrefFor(item.code);
  const prevHref = prev ? hrefFor(prev) : undefined;
  const nextHref = next ? hrefFor(next) : undefined;

  const nav = "flex h-10 items-center md:h-9 rounded-md border border-line-strong bg-surface px-3 text-sm font-[550] no-underline hover:bg-sunken";
  const off = "flex h-10 items-center md:h-9 rounded-md border border-line px-3 text-sm text-subtle opacity-50";

  return (
    <>
      <PanelKeys prev={prevHref} next={nextHref} close={closeHref} />
      <Link href={closeHref} scroll={false} aria-label="Fermer" className="fixed inset-0 z-30 bg-black/25 lg:hidden" />
      <aside
        aria-label={`Article ${item.code}`}
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[600px] flex-col border-l border-line bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          {prevHref ? (
            <Link href={prevHref} scroll={false} className={nav} title="Article précédent (flèche ←)">
              ← {prev}
            </Link>
          ) : (
            <span className={off}>←</span>
          )}
          <span className="text-xs text-subtle tabular-nums">{position}</span>
          {nextHref ? (
            <Link href={nextHref} scroll={false} className={nav} title="Article suivant (flèche →)">
              {next} →
            </Link>
          ) : (
            <span className={off}>→</span>
          )}
          <Link href={closeHref} scroll={false} className={`${nav} ml-auto`} title="Fermer (Échap)">
            Fermer ✕
          </Link>
        </header>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[13px] text-subtle">{item.code}</span>
            <StatusBadge status={displayStatus(readyStatus(item.status, readiness), reminders.some((r) => new Date(r.due_at) <= new Date()))} />
            <span className="ml-auto text-lg font-[650] tabular-nums">{formatCents(item.current_price_cents)}</span>
          </div>
          <h2 className="m-0 text-xl font-[650] tracking-[-0.02em]">{item.title ?? "Sans titre"}</h2>

          <PanelPhotos photos={photos} />

          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/articles/${item.code}/modifier?retour=${encodeURIComponent(here)}`} variant="primary">
              Modifier
            </ButtonLink>
            <ButtonLink href={`/articles/${item.code}/modifier?retour=${encodeURIComponent(here)}#prix`}>Changer le prix</ButtonLink>
            <ButtonLink href={`/articles/${item.code}`}>Fiche complète</ButtonLink>
          </div>
          <StepButtons itemId={item.id} status={item.status} priceCents={item.current_price_cents} muted={toFill.length > 0} />
          {toFill.length ? <p className="m-0 -mt-2 text-[13px] text-subtle">Pour publier, il manque : {toFill.join(", ")}</p> : null}
          {readiness?.photoNote ? <p className="m-0 -mt-2 text-[13px] text-subtle">📷 Photos à compléter · {readiness.photoNote}</p> : null}

          <CopyBlock label={`Titre · ${title.length} caractères`} text={title || "Complétez la fiche pour générer le titre."} />
          <CopyBlock label="Description" text={description} multiline />

          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
            <Row label="Catégorie" value={item.categories?.vinted_path ?? item.categories?.name} />
            <Row label="Marque" value={item.brands?.name} />
            <Row label="Taille" value={item.size_label} />
            <Row label="Rangement" value={item.storage_location} />
            <Row label="Couleur" value={splitColors(item.color).join(", ") || null} />
            <Row label="Matière" value={item.material} />
            <Row label="État" value={item.condition ? CONDITION_LABELS[item.condition] : null} />
            <Row label="Défauts" value={defects.length ? defects.join(", ") : "aucun"} />
            <Row label="Mesures" value={measures.length ? measures.map((m) => `${m.label} ${m.valueCm} cm`).join(" · ") : null} />
          </dl>
        </div>
      </aside>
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
