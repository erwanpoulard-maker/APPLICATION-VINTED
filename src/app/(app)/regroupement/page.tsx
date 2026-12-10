import { Suspense } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconGroups, IconImport } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listItems, listItemsAwaitingPhotos, listUnsortedPhotos } from "@/lib/data/queries";
import { UnsortedBoard } from "./unsorted-board";

export const metadata = { title: "Photos à trier" };

export default function UnsortedPage() {
  return (
    <>
      <PageHeader
        title="Photos à trier"
        description="Les photos en attente : photo oubliée, photo seule, sans date fiable, retirée d’un article… « Chercher l’article » propose les articles qui ressemblent le plus, vous choisissez. Rien n’est rangé sans votre clic."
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
  const [photos, awaiting, items] = await Promise.all([listUnsortedPhotos(), listItemsAwaitingPhotos(), listItems()]);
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
          <CardTitle aside={`${photos.length} photo(s)`}>En attente</CardTitle>
          <UnsortedBoard photos={photos} items={(items ?? []).map((i) => ({ id: i.id, code: i.code, title: i.title }))} />
        </Card>
      )}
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
