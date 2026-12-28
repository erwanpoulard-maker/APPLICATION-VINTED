import { plural } from "@/lib/text/plural";
import { Suspense } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconGroups, IconImport } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listItems, listItemsAwaitingPhotos, listTrashedPhotos, listUnsortedPhotos } from "@/lib/data/queries";
import { TrashBoard } from "./trash-board";
import { UnsortedBoard } from "./unsorted-board";

export const metadata = { title: "Photos à trier" };

export default function UnsortedPage() {
  return (
    <>
      <PageHeader
        title="Photos à trier"
        description="Les photos oubliées, seules ou retirées d’un article. « Chercher l’article » propose ceux qui ressemblent le plus, vous choisissez. Rien n’est rangé sans votre clic."
        actions={
          <ButtonLink href="/importer" variant="primary">
            <IconImport size={16} />
            Importer une séance
          </ButtonLink>
        }
      />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const [photos, awaiting, items, trashed] = await Promise.all([listUnsortedPhotos(), listItemsAwaitingPhotos(), listItems(), listTrashedPhotos()]);
  if (photos === null) {
    return <EmptyState title="Base de données non branchée">Les photos envoyées apparaîtront ici.</EmptyState>;
  }
  return (
    <>
      {photos.length === 0 ? (
        <EmptyState icon={<IconGroups />} title="Rien à trier">
          Toutes vos photos sont rattachées à un article.
        </EmptyState>
      ) : (
        <Card>
          <CardTitle aside={`${plural(photos.length, "photo(s)")}`}>En attente</CardTitle>
          <UnsortedBoard photos={photos} items={(items ?? []).map((i) => ({ id: i.id, numero: i.numero, title: i.title }))} />
        </Card>
      )}
      {trashed?.length ? (
        <Card>
          <CardTitle aside="restaurables ; « Supprimer définitivement » demande confirmation">Corbeille · {plural(trashed.length, "photo(s)")}</CardTitle>
          <TrashBoard photos={trashed} />
        </Card>
      ) : null}
      {awaiting.length > 0 ? (
        <Card>
          <CardTitle aside="saisis récemment, en attente de leurs photos">Articles sans photo</CardTitle>
          <ul className="m-0 grid list-none gap-x-10 p-0 sm:grid-cols-2">
            {awaiting.map((a) => (
              <li key={a.id} className="border-b border-line py-3">
                <Link href={`/articles/${a.code}`} className="block no-underline hover:underline">
                  <b>{a.title ?? "Sans titre"}</b> {a.numero ? <span className="text-sm text-subtle">N° {a.numero}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
