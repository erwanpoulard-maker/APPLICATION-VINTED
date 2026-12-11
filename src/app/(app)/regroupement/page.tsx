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
        description="Les photos en attente : photo oubliée, photo seule, sans date fiable, retirée d’un article… « Chercher l’article » propose les articles qui ressemblent le plus, vous choisissez. Rien n’est rangé sans votre clic. En bas, la corbeille : restaurer ou supprimer définitivement."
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
          <UnsortedBoard photos={photos} items={(items ?? []).map((i) => ({ id: i.id, code: i.code, title: i.title }))} />
        </Card>
      )}
      {trashed?.length ? (
        <Card>
          <CardTitle aside="restaurables ; « Supprimer définitivement » demande confirmation">Corbeille · {plural(trashed.length, "photo(s)")}</CardTitle>
          <TrashBoard photos={trashed} />
        </Card>
      ) : null}
      {awaiting.length > 0 ? (
        <Card>
          <CardTitle aside="saisis récemment, en attente de leurs photos">Articles sans photo</CardTitle>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {awaiting.map((a) => (
              <li key={a.id}>
                <Link href={`/articles/${a.code}`} className="font-[550] text-pin-ink">
                  {a.code}
                </Link>{" "}
                · {a.title ?? "sans titre"}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
