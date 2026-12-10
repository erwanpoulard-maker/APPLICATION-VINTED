import { Suspense } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getSettings, getTextTemplates } from "@/lib/data/queries";
import { TemplateEditor } from "./template-editor";
import { MarginForm } from "./margin-form";
import { formatCentsInput } from "@/lib/money";

export const metadata = { title: "Réglages" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Réglages" description="Modèles d’annonce, délais, catégories et mesures, correspondances de colonnes Excel." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

async function SettingsContent() {
  const [data, templates] = await Promise.all([getSettings(), getTextTemplates()]);
  const s = data?.settings;

  return (
    <div className="flex flex-col gap-4">
      <Card id="modeles">
        <CardTitle aside="utilisés sur chaque fiche article, prêts à copier dans Vinted">Titre et description des annonces</CardTitle>
        <TemplateEditor title={templates.titre} description={templates.description} />
      </Card>

      <Card id="prix">
        <CardTitle aside="sert au prix plancher et aux conseils face aux offres">Prix et offres</CardTitle>
        <MarginForm initial={formatCentsInput(s?.min_margin_cents) ?? ""} />
      </Card>

      <Card>
        <CardTitle>Atelier</CardTitle>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-sm">
          <dt className="text-subtle">Format du numéro d’article</dt>
          <dd className="m-0 font-mono font-[550]">{s ? `${s.item_code_prefix}-0001, puis prochain n° ${s.next_item_number}` : "A-0001"}</dd>
          <dt className="text-subtle">Rappel « réexaminer le prix »</dt>
          <dd className="m-0 font-[550]">{s?.reminder_default_days ?? 21} jours après publication</dd>
          <dt className="text-subtle">Regroupement sans nombre d’articles</dt>
          <dd className="m-0 font-[550]">nouvelle série après {s?.grouping_gap_seconds ?? 45} s d’écart</dd>
          <dt className="text-subtle">Libération des photos après vente</dt>
          <dd className="m-0 font-[550]">
            {s?.auto_release_photos_after_days ? `proposée ${s.auto_release_photos_after_days} jours après la vente` : "désactivée (manuelle uniquement)"}
          </dd>
        </dl>
        <p className="m-0 mt-3 text-xs text-subtle">La modification de ces réglages depuis l’écran arrive en V1.</p>
      </Card>

      <Card>
        <CardTitle aside="catalogue Vinted : chaque catégorie apparaît ici dès qu’un article l’utilise">Catégories utilisées et mesures</CardTitle>
        {data && data.categories.some((c) => c.account_id) ? (
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
            {data.categories.filter((c) => c.account_id).map((c) => (
              <li key={c.id} className="rounded-md border border-line bg-sunken px-3 py-2.5 text-sm">
                <span className="font-[550]">{c.name}</span>
                <span className="block text-xs text-subtle">
                  {c.measure_definitions.length
                    ? [...c.measure_definitions]
                        .sort((a, b) => a.sort_order - b.sort_order)
                        .map((m) => m.label + (m.required ? " *" : ""))
                        .join(" · ")
                    : "aucune mesure"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-sm text-subtle">Aucune catégorie utilisée pour l’instant.</p>
        )}
      </Card>

      <Card id="excel">
        <CardTitle aside="les noms et l’ordre des colonnes peuvent varier">Import Excel</CardTitle>
        <p className="m-0 text-sm text-muted">
          À l’import, chaque colonne est reconnue automatiquement (Marque, Taille, Prix d’achat, Aisselle-aisselle…) et vous confirmez la correspondance. Elle est mémorisée : le prochain fichier au même format est reconnu sans rien refaire.
          Un aperçu montre les articles créés, mis à jour ou ignorés avant tout enregistrement.
        </p>
        {data && data.mappings.length > 0 ? (
          <ul className="m-0 mt-3 list-none p-0 text-sm">
            {data.mappings.map((m) => (
              <li key={m.id}>{m.name}</li>
            ))}
          </ul>
        ) : (
          <p className="m-0 mt-3 text-xs text-subtle">Aucune correspondance enregistrée. L’écran d’import arrive en V1.</p>
        )}
      </Card>
    </div>
  );
}
