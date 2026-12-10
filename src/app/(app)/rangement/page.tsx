import { Suspense } from "react";
import Link from "next/link";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconBox, IconSearch } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { listItemsForStorage, listKnownLocations, type StorageView } from "@/lib/data/storage";
import { StorageSheet } from "./storage-sheet";

export const metadata = { title: "Rangement" };

const VIEWS: { id: StorageView; label: string }[] = [
  { id: "a_ranger", label: "Sans emplacement" },
  { id: "stock", label: "Tout le stock" },
  { id: "a_expedier", label: "Vendus à expédier" },
];

export default function StoragePage({ searchParams }: PageProps<"/rangement">) {
  return (
    <>
      <PageHeader
        title="Rangement"
        description="Notez où vous rangez chaque vêtement, puis retrouvez-le en tapant son numéro ou son bac. Entrée enregistre et passe à l’article suivant, Ctrl+D recopie l’emplacement du dessus."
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
  const view = VIEWS.find((v) => v.id === params.vue)?.id ?? "a_ranger";
  const [rows, known] = await Promise.all([listItemsForStorage(view, q), listKnownLocations()]);

  const tab = (on: boolean) =>
    cn(
      "rounded-md border px-3 py-1.5 text-[13px] font-[550] no-underline transition-colors",
      on ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-muted hover:bg-sunken",
    );

  return (
    <div className="flex flex-col gap-3">
      <Form action="/rangement" className="flex flex-wrap items-center gap-2">
        <label className="flex h-[42px] w-[420px] max-w-full items-center gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:border-pin">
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
          <Link href={`/rangement?vue=${view}`} className="text-sm">
            Effacer la recherche
          </Link>
        ) : null}
      </Form>

      {q ? null : (
        <nav aria-label="Filtre" className="flex flex-wrap gap-1.5">
          {VIEWS.map((v) => (
            <Link key={v.id} href={v.id === "a_ranger" ? "/rangement" : `/rangement?vue=${v.id}`} className={tab(v.id === view)}>
              {v.label}
            </Link>
          ))}
        </nav>
      )}

      {rows === null ? (
        <EmptyState title="Base de données non branchée">Les articles apparaîtront ici dès que Supabase sera configuré.</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState icon={<IconBox />} title={q ? `Rien trouvé pour « ${q} »` : view === "a_ranger" ? "Tout est rangé" : "Aucun article ici"}>
          {q
            ? "Vérifiez le numéro, ou cherchez par bac ou par marque."
            : view === "a_ranger"
              ? "Chaque article en stock a un emplacement. Ouvrez « Tout le stock » pour en changer."
              : "Aucun article ne correspond à ce filtre pour l’instant."}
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
          <StorageSheet key={`${view}|${q}`} rows={rows} known={known} />
        </>
      )}
    </div>
  );
}
