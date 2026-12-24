import { Suspense } from "react";
import Link from "next/link";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconBox, IconSearch } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { countStockViews, listItemsForStorage, listKnownLocations } from "@/lib/data/storage";
import { STOCK_VIEWS } from "@/lib/domain/stages";
import { vuesParId } from "@/lib/revers/vues";
import { StorageSheet } from "./storage-sheet";

export const metadata = { title: "Stock" };

export default function StoragePage({ searchParams }: PageProps<"/rangement">) {
  return (
    <>
      <PageHeader
        title="Stock"
        description="Où en est chaque article, et où il est rangé. Après l’avoir mis sur Vinted, vendu ou expédié, cliquez le bouton de la ligne : l’article passe dans la bonne partie."
      />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Storage searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Storage({ searchParams }: { searchParams: PageProps<"/rangement">["searchParams"] }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const view = STOCK_VIEWS.find((v) => v.id === params.vue)?.id ?? "tout";
  const unplaced = params.sans === "1";
  const [rows, known, counts, vues] = await Promise.all([listItemsForStorage(view, q, unplaced), listKnownLocations(), countStockViews(), vuesParId()]);
  const current = STOCK_VIEWS.find((v) => v.id === view)!;
  const href = (v: string, sans = false) => {
    const sp = new URLSearchParams();
    if (v !== "tout") sp.set("vue", v);
    if (sans) sp.set("sans", "1");
    const s = sp.toString();
    return s ? `/rangement?${s}` : "/rangement";
  };

  return (
    <div className="flex flex-col gap-5">
      {q ? null : (
        <nav aria-label="Parties du stock" className="rv-puces">
          {STOCK_VIEWS.map((v) => (
            <Link key={v.id} href={href(v.id)} className="rv-puce" data-on={v.id === view || undefined}>
              {v.label}
              <small>{counts[v.id]}</small>
            </Link>
          ))}
        </nav>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Form action="/rangement" className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          <label className="rv-chercher">
            <IconSearch />
            <span className="sr-only">Retrouver un article</span>
            <input
              name="q"
              defaultValue={q}
              autoFocus={!!q || undefined}
              autoComplete="off"
              placeholder="N° d’article (A-0012 ou 12), bac, marque…"
              className="rv-nu"
            />
          </label>
          <Button type="submit" variant="primary">
            Retrouver
          </Button>
          {q ? (
            <Link href={href(view)} className="rv-lien">
              Effacer la recherche
            </Link>
          ) : null}
        </Form>
        {q ? null : (
          <Link href={href(view, !unplaced)} className="rv-puce md:ml-auto" data-on={unplaced || undefined}>
            Sans emplacement <small>{counts.sansEmplacement}</small>
          </Link>
        )}
      </div>

      {rows === null ? (
        <EmptyState title="Base de données non branchée">Les articles apparaîtront ici dès que Supabase sera configuré.</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState icon={<IconBox />} title={q ? `Rien trouvé pour « ${q} »` : unplaced ? "Tout est rangé" : "Aucun article ici"}>
          {q ? "Vérifiez le numéro, ou cherchez par bac ou par marque." : unplaced ? "Chaque article de cette partie a un emplacement." : current.empty}
        </EmptyState>
      ) : (
        <>
          {q ? (
            <p className="m-0 text-[22px] leading-tight font-bold">
              {rows.length} article{rows.length > 1 ? "s" : ""} trouvé{rows.length > 1 ? "s" : ""}
              {rows.length === 1 && rows[0].location ? (
                <>
                  {" "}
                  rangé dans <span className="text-pin">{rows[0].location}</span>
                </>
              ) : null}
            </p>
          ) : null}
          <StorageSheet key={`${view}|${q}|${unplaced}`} rows={rows} known={known} vues={vues} />
        </>
      )}
    </div>
  );
}
