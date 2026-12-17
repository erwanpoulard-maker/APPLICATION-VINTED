import { Suspense } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { IconList, IconPlus } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/components/ui/cn";
import { listItems } from "@/lib/data/queries";
import { displayStatus, ITEM_STATUSES, STATUS_STYLES, type ItemStatus } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import { ItemPanel } from "./_panel/item-panel";
import { EditableRow } from "@/components/ui/edit-on-double-click";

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
        description="Le tableau de tout votre stock. Un clic sur un article l’ouvre à droite ; un double-clic l’ouvre directement en modification."
        actions={
          <>
            <ButtonLink href="/articles/a-completer">✨ Compléter avec l’IA</ButtonLink>
            <ButtonLink href="/articles/en-lot">Modifier plusieurs</ButtonLink>
            <a href="/articles/export" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-surface px-3.5 text-sm font-[550] text-ink no-underline hover:bg-sunken md:h-[38px]" download>
              Sauvegarde Excel
            </a>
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
      <nav aria-label="Filtrer par statut" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {TABS.map((t) => {
          const on = t.status === status;
          return (
            <Link
              key={t.label}
              href={t.status ? `/articles?statut=${t.status}` : "/articles"}
              aria-current={on ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-md border px-3 py-2 text-[13px] font-[550] whitespace-nowrap no-underline transition-colors md:py-1.5",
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
        <>
        {/* Téléphone : une carte par article, toute la ligne se touche. */}
        <ul className="m-0 flex list-none flex-col gap-2 p-0 md:hidden">
          {items.map((it) => (
            <li key={it.id}>
              <Link
                href={hrefFor(it.code)}
                scroll={false}
                aria-current={it.code === open ? "true" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg border border-line bg-surface p-2.5 no-underline active:bg-sunken",
                  it.code === open && "border-pin bg-pin-soft",
                )}
              >
                {it.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                  <img src={it.thumbUrl} alt="" className="size-[68px] shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="size-[68px] shrink-0 rounded-md bg-placeholder" title="Pas encore de photo" />
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-baseline gap-2">
                    <span className="line-clamp-2 min-w-0 flex-1 text-[15px] leading-snug font-[550]">{it.title ?? "Sans titre"}</span>
                    <span className="shrink-0 text-[15px] font-[650] tabular-nums">{formatCents(it.current_price_cents)}</span>
                  </span>
                  <span className="truncate font-mono text-xs text-subtle">
                    {[it.code, it.brand, it.size_label ? `T. ${it.size_label}` : null, it.storage_location].filter(Boolean).join(" · ")}
                  </span>
                  <span>
                    <StatusBadge status={displayStatus(it.status, it.dueReminder)} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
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
                <EditableRow
                  key={it.id}
                  code={it.code}
                  back={base}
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
                </EditableRow>
              ))}
            </tbody>
          </table>
        </div>
        </>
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
