import { Suspense } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconFile, IconList, IconPlus } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/components/ui/cn";
import { listItems } from "@/lib/data/queries";
import { displayStatus, ITEM_STATUSES, STATUS_STYLES, type ItemStatus } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import { ItemPanel } from "./_panel/item-panel";

export const metadata = { title: "Articles" };

const TABS: { label: string; status?: ItemStatus }[] = [
  { label: "Tous" },
  { label: STATUS_STYLES.brouillon.label, status: "brouillon" },
  { label: STATUS_STYLES.pret.label, status: "pret" },
  { label: STATUS_STYLES.publie.label, status: "publie" },
  { label: STATUS_STYLES.reserve.label, status: "reserve" },
  { label: STATUS_STYLES.vendu.label, status: "vendu" },
];

export default function ArticlesPage({ searchParams }: PageProps<"/articles">) {
  return (
    <>
      <PageHeader
        title="Articles"
        description="Le tableau de tout votre stock. Le plus simple : importez une séance photo, les articles se créent tout seuls."
        actions={
          <>
            <ButtonLink href="/reglages#excel">
              <IconFile size={16} />
              Importer un Excel
            </ButtonLink>
            <ButtonLink href="/articles/nouveau" variant="primary">
              <IconPlus />
              Nouvel article
            </ButtonLink>
          </>
        }
      />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <ArticlesTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ArticlesTable({ searchParams }: { searchParams: PageProps<"/articles">["searchParams"] }) {
  const params = await searchParams;
  const raw = typeof params.statut === "string" ? params.statut : undefined;
  const status = raw && (ITEM_STATUSES as readonly string[]).includes(raw) ? (raw as ItemStatus) : undefined;
  const items = await listItems({ status });
  const open = typeof params.ouvert === "string" ? params.ouvert : undefined;

  // L'adresse garde le filtre : on peut recharger ou revenir en arrière sans perdre sa place.
  const base = status ? `/articles?statut=${status}` : "/articles";
  const hrefFor = (code: string) => `${base}${status ? "&" : "?"}ouvert=${encodeURIComponent(code)}`;
  const openIndex = open && items ? items.findIndex((it) => it.code === open) : -1;

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Filtrer par statut" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => {
          const on = t.status === status;
          return (
            <Link
              key={t.label}
              href={t.status ? `/articles?statut=${t.status}` : "/articles"}
              aria-current={on ? "page" : undefined}
              className={cn(
                "rounded-md border px-3 py-1.5 text-[13px] font-[550] no-underline transition-colors",
                on ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-muted hover:bg-sunken",
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      {!items || items.length === 0 ? (
        <EmptyState
          icon={<IconList />}
          title={status ? "Aucun article dans ce statut" : "Aucun article pour l’instant"}
          action={
            <ButtonLink href="/articles/nouveau" variant="primary">
              <IconPlus />
              Saisir un article
            </ButtonLink>
          }
        >
          Saisissez vos articles dans l’ordre de la séance photo : chacun reçoit un numéro permanent (A-0001), puis l’import range les photos dans le bon article.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs font-[550] text-subtle">
                <th className="px-4 py-2.5 font-[550]">Article</th>
                <th className="px-4 py-2.5 font-[550]">Marque</th>
                <th className="px-4 py-2.5 font-[550]">Taille</th>
                <th className="px-4 py-2.5 font-[550]">Rangement</th>
                <th className="px-4 py-2.5 text-right font-[550]">Prix</th>
                <th className="px-4 py-2.5 font-[550]">Statut</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr
                  key={it.id}
                  aria-current={it.code === open ? "true" : undefined}
                  className={cn("border-b border-line last:border-0 hover:bg-[#f8faf8]", it.code === open && "bg-pin-soft hover:bg-pin-soft")}
                >
                  <td className="px-4 py-2.5">
                    <Link href={hrefFor(it.code)} scroll={false} className="flex items-center gap-3 no-underline">
                      {it.thumbUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                        <img src={it.thumbUrl} alt="" className="size-11 shrink-0 rounded-sm object-cover" />
                      ) : (
                        <span className="size-11 shrink-0 rounded-sm bg-placeholder" title="Pas encore de photo" />
                      )}
                      <span className="flex flex-col">
                        <span className="font-[550]">{it.title ?? "Sans titre"}</span>
                        <span className="font-mono text-xs text-subtle">
                          {it.code}
                          {it.category ? ` · ${it.category}` : ""}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">{it.brand ?? "—"}</td>
                  <td className="px-4 py-2.5">{it.size_label ?? "—"}</td>
                  <td className="px-4 py-2.5">{it.storage_location ?? <span className="text-subtle">—</span>}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatCents(it.current_price_cents)}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={displayStatus(it.status, it.dueReminder)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items && openIndex >= 0 ? (
        <Suspense fallback={null}>
          <ItemPanel
            code={items[openIndex].code}
            hrefFor={hrefFor}
            closeHref={base}
            prev={items[openIndex - 1]?.code}
            next={items[openIndex + 1]?.code}
            position={`${openIndex + 1} / ${items.length}`}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
