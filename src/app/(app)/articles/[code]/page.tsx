import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconImport } from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { getItemByCode } from "@/lib/data/queries";
import { CONDITION_LABELS, displayStatus, STATUS_STYLES } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import { itemTemplateValues, renderTemplate } from "@/lib/text/templates";

export const metadata = { title: "Fiche article" };

// Modèles par défaut, identiques à ceux copiés dans chaque compte (table text_templates).
const DEFAULT_TITLE = "{type} {marque} {couleur} taille {taille}";
const DEFAULT_DESCRIPTION =
  "{type} {marque} {couleur}{matiere?, }{matiere}. Taille {taille}.\n{etat}{defauts?\nDéfauts : }{defauts}.\n{mesures?Mesures à plat : }{mesures}\nEnvoi rapide et soigné.";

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
  const data = await getItemByCode(decodeURIComponent(code));
  if (data === null) {
    return (
      <EmptyState title="Base de données non branchée">
        La fiche s’affichera ici dès que Supabase sera configuré (voir le README).
      </EmptyState>
    );
  }
  if (!data.item) notFound();

  const { item, measures, prices, history, reminders, photos } = data;
  const status = displayStatus(item.status, reminders.some((r) => new Date(r.due_at) <= new Date()));
  const values = itemTemplateValues({
    type: item.categories?.name?.split(" (")[0] ?? item.title,
    brand: item.brands?.name,
    color: item.color,
    size: item.size_label,
    material: item.material,
    conditionLabel: item.condition ? CONDITION_LABELS[item.condition] : null,
    measures,
  });
  const title = renderTemplate(DEFAULT_TITLE, values);
  const description = renderTemplate(DEFAULT_DESCRIPTION, values);

  return (
    <>
      <section className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="font-mono text-[13px] text-subtle">
            N° {item.code} · ajouté le {dateFmt.format(new Date(item.created_at))}
          </span>
          <h1 className="m-0 text-[28px] font-[650] tracking-[-0.025em]">{item.title ?? "Sans titre"}</h1>
        </div>
        <StatusBadge status={status} className="mb-1.5" />
      </section>

      <section className="flex flex-wrap gap-4">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
          <Card>
            <CardTitle aside={photos.length ? `${photos.length} photo(s) · la première est la photo principale` : undefined}>Photos</CardTitle>
            {photos.length === 0 ? (
              <div className="flex flex-wrap items-center gap-3 text-sm text-subtle">
                Aucune photo rattachée pour l’instant.
                <ButtonLink href="/importer">
                  <IconImport size={16} />
                  Importer la séance
                </ButtonLink>
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2.5">
                {photos.map((p) => (
                  <span key={p.id} className="aspect-[3/4] rounded-[10px] bg-placeholder" title="Vignette (liens signés en V1)" />
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardTitle aside="d’après vos règles · sans IA">Annonce générée</CardTitle>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-[550] text-subtle">Titre · {title.length} caractères</span>
                <p className="m-0 rounded-md border border-line bg-sunken px-3 py-2 text-sm font-[550]">{title || "Complétez la fiche pour générer le titre."}</p>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-[550] text-subtle">Description</span>
                <p className="m-0 rounded-md border border-line bg-sunken px-3 py-2 text-sm whitespace-pre-line">{description}</p>
              </div>
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
          <Card>
            <CardTitle>Caractéristiques</CardTitle>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <Row label="Catégorie" value={item.categories?.name} />
              <Row label="Marque" value={item.brands?.name} />
              <Row label="Taille" value={item.size_label} />
              <Row label="Matière" value={item.material} />
              <Row label="Couleur" value={item.color} />
              <Row label="État" value={item.condition ? CONDITION_LABELS[item.condition] : null} />
              <Row label="Emplacement" value={item.storage_location} />
            </dl>
          </Card>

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
            <CardTitle>Prix</CardTitle>
            <span className="text-[26px] font-[650] tracking-[-0.03em] tabular-nums">{formatCents(item.current_price_cents)}</span>
            <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0 text-sm text-muted">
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
