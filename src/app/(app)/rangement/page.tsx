import { Suspense } from "react";
import Link from "next/link";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconBox, IconSearch } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { countStockViews, listItemsForStorage, listKnownLocations } from "@/lib/data/storage";
import { STOCK_VIEWS } from "@/lib/domain/stages";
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
  const [rows, known, counts] = await Promise.all([listItemsForStorage(view, q, unplaced), listKnownLocations(), countStockViews()]);
  const current = STOCK_VIEWS.find((v) => v.id === view)!;
  const href = (v: string, sans = false) => {
    const sp = new URLSearchParams();
    if (v !== "tout") sp.set("vue", v);
    if (sans) sp.set("sans", "1");
    const s = sp.toString();
    return s ? `/rangement?${s}` : "/rangement";
  };

  const tab = (on: boolean) =>
    cn(
      "flex shrink-0 items-center gap-2 rounded-md border px-3.5 py-2 text-[14px] font-[550] whitespace-nowrap no-underline transition-colors",
      on ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-muted hover:bg-sunken",
    );

  return (
    <div className="flex flex-col gap-3">
      {q ? null : (
        <nav aria-label="Parties du stock" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {STOCK_VIEWS.map((v) => (
            <Link key={v.id} href={href(v.id)} className={tab(v.id === view)}>
              {v.label}
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", v.id === view ? "bg-white/20" : "bg-sunken")}>{counts[v.id]}</span>
            </Link>
          ))}
        </nav>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Form action="/rangement" className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          <label className="flex h-11 min-w-0 flex-1 items-center md:h-[42px] md:w-[420px] md:flex-none gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:border-pin">
            <IconSearch />
            <span className="sr-only">Retrouver un article</span>
            <input
              name="q"
              defaultValue={q}
              autoFocus={!!q || undefined}
              autoComplete="off"
              placeholder="N° d’article (A-0012 ou 12), bac, marque…"
              className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none"
            />
          </label>
          <Button type="submit" variant="primary">
            Retrouver
          </Button>
          {q ? (
            <Link href={href(view)} className="text-sm">
              Effacer la recherche
            </Link>
          ) : null}
        </Form>
        {q ? null : (
          <Link href={href(view, !unplaced)} className={cn("ml-auto text-sm", unplaced && "font-[550]")}>
            {unplaced ? "✓ Seulement sans emplacement · tout afficher" : `Seulement les articles sans emplacement (${counts.sansEmplacement})`}
          </Link>
        )}
      </div>

      {rows === null ? (
        <EmptyState title="Base de données non branchée">Les articles apparaîtront ici dès que Supabase sera configuré.</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState icon={<IconBox />} title={q ? `Rien trouvé pour « ${q} »` : unplaced ? "Tout est rangé" : "Aucun article ici"}>
          {q ? "Vérifiez le numéro, ou cherchez par bac ou par marque." : unplaced ? "Chaque article de cette partie a un emplacement." : current.empty}
        </EmptyState>
      ) : (
        <>
          {q ? (
            <p className="m-0 text-sm text-subtle">
              {rows.length} article{rows.length > 1 ? "s" : ""} trouvé{rows.length > 1 ? "s" : ""}
              {rows.length === 1 && rows[0].location ? (
                <>
                  {" "}
                  · rangé dans <strong className="text-ink">{rows[0].location}</strong>
                </>
              ) : null}
            </p>
          ) : null}
          <StorageSheet key={`${view}|${q}|${unplaced}`} rows={rows} known={known} />
        </>
      )}
    </div>
  );
}
