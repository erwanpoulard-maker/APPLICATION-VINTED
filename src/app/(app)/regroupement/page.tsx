import { Suspense } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconGroups, IconImport } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listItemsAwaitingPhotos, listUnsortedPhotos } from "@/lib/data/queries";

export const metadata = { title: "Photos à trier" };

const timeFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export default function UnsortedPage() {
  return (
    <>
      <PageHeader
        title="Photos à trier"
        description="Les photos envoyées sans article (sans date fiable, retirées d’un article…). Pour les rattacher, ouvrez l’article puis « Ajouter des photos à trier »."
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
  const [photos, awaiting] = await Promise.all([listUnsortedPhotos(), listItemsAwaitingPhotos()]);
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
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2 p-0">
            {photos.map((p) => (
              <li key={p.id} className="overflow-hidden rounded-md border border-line bg-placeholder">
                {p.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                  <img src={p.thumbUrl} alt={p.name} className="aspect-[3/4] w-full object-cover" />
                ) : null}
                <span className="block truncate px-1.5 py-1 text-[11px] text-subtle">{p.takenAt ? timeFmt.format(new Date(p.takenAt)) : p.name}</span>
              </li>
            ))}
          </ul>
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
