import Link from "next/link";
import { Suspense } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getSettings, getTextTemplates } from "@/lib/data/queries";
import { TemplateEditor } from "./template-editor";
import { DEFAULT_MARGIN_SETTINGS } from "@/lib/sourcing/margin";
import { FeesForm, MarginForm } from "./margin-form";
import { ReminderForm } from "./reminder-form";
import { PasswordForm } from "./password-form";
import { formatCentsInput } from "@/lib/money";

export const metadata = { title: "Réglages" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Réglages" description="Vos annonces, votre marge minimale, les rappels et votre mot de passe." />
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
    <div className="rv-reglages">
      <Card id="modeles">
        <CardTitle aside="utilisés sur chaque fiche, repris par l’extension">Titre et description des annonces</CardTitle>
        <TemplateEditor title={templates.titre} description={templates.description} />
      </Card>

      <Card id="prix">
        <CardTitle aside="sert au prix plancher et aux conseils face aux offres">Prix et offres</CardTitle>
        <div className="flex flex-col gap-6">
          <MarginForm initial={formatCentsInput(s?.min_margin_cents) ?? ""} />
          <FeesForm initial={formatCentsInput(s?.sourcing_cost_per_sale_cents ?? DEFAULT_MARGIN_SETTINGS.costPerSaleCents)!} />
        </div>
      </Card>

      <Card>
        <CardTitle aside="numérotation et rappels">Articles</CardTitle>
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm">
            <span className="text-subtle">Numéro des articles : </span>
            <span className="font-bold">{s ? `${s.item_code_prefix}-0001, prochain n° ${s.next_item_number}` : "A-0001"}</span>
          </p>
          <ReminderForm initial={s?.reminder_default_days ?? 21} />
        </div>
      </Card>

      <Card>
        <CardTitle aside="catalogue Vinted : chaque catégorie apparaît ici dès qu’un article l’utilise">Catégories utilisées et mesures</CardTitle>
        {data && data.categories.some((c) => c.account_id) ? (
          <ul className="m-0 grid list-none gap-x-8 p-0 sm:grid-cols-2">
            {data.categories.filter((c) => c.account_id).map((c) => (
              <li key={c.id} className="border-b border-line py-3">
                <span className="font-bold">{c.name}</span>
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

      <Card id="connexion">
        <CardTitle aside="pour vous connecter sur iPhone">Mot de passe</CardTitle>
        <PasswordForm />
      </Card>

      <Card id="excel">
        <CardTitle aside="pour un gros lot d’articles">Import Excel</CardTitle>
        <p className="m-0 text-sm text-muted">
          Les mesures se remplissent par Excel sur la page{" "}
          <Link href="/mesures" className="rv-lien">
            Mesures à saisir
          </Link>
          {" "}: le fichier à remplir liste vos articles avec leur numéro. Les articles eux-mêmes se créent depuis l’import de photos.
        </p>
      </Card>

      <Card>
        <CardTitle aside="l’animation d’entrée">Ouverture de Vendia</CardTitle>
        <p className="m-0">
          <Link href="/?ouverture=1" className="rv-lien">
            Revoir l’ouverture
          </Link>
        </p>
      </Card>
    </div>
  );
}
