import { Suspense } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button";
import { getTextTemplates } from "@/lib/data/queries";
import { resolveCategory } from "@/lib/catalog/vinted";
import { ListingTemplateForm } from "./listing-template-form";

export const metadata = { title: "Modèles d’annonce" };

export default function TemplatesPage() {
  return (
    <>
      <PageHeader
        title="Modèles d’annonce"
        description="Un modèle par type d’article (« Jean », « Pull laine »…), avec des trous comme {marque} ou {taille} que Vendia remplit avec la fiche. Liez un modèle à une catégorie : il servira tout seul à ses articles. Sinon, choisissez-le sur la fiche."
        actions={<ButtonLink href="/publication">← À publier</ButtonLink>}
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Templates />
      </Suspense>
    </>
  );
}

async function Templates() {
  const t = await getTextTemplates();
  return (
    <div className="flex flex-col gap-4">
      {t.custom.map((m) => (
        <Card key={m.id}>
          <details>
            <summary className="flex cursor-pointer items-center gap-3 text-[15px] font-semibold">
              {m.name}
              <span className="text-xs font-normal text-subtle">{m.category_key ? (resolveCategory(m.category_key)?.path ?? m.category_key) : "aucune catégorie : à choisir sur la fiche"}</span>
            </summary>
            <div className="mt-4">
              <ListingTemplateForm initial={m} />
            </div>
          </details>
        </Card>
      ))}
      <Card>
        <CardTitle aside="part du modèle général des réglages">Nouveau modèle</CardTitle>
        <ListingTemplateForm initial={{ id: "", name: "", category_key: null, title_template: t.titre, description_template: t.description }} />
      </Card>
      <p className="m-0 text-xs text-subtle">
        Sans modèle choisi ni catégorie liée, la fiche utilise le modèle général des <a href="/reglages#modeles">réglages</a>. Une description retouchée à la main sur la fiche
        reste prioritaire.
      </p>
    </div>
  );
}
