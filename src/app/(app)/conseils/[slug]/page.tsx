import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SheetBody } from "@/components/advice/sheet-body";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { DEFAULT_SHEETS } from "@/lib/advice/defaults";
import { themeLabel } from "@/lib/advice/themes";
import { getAdviceSheet } from "@/lib/data/advice";
import { deleteSheet, resetSheet } from "../actions";
import { SetupSqlNotice } from "../setup-sql-notice";

export const metadata = { title: "Fiche conseil" };

export default function SheetPage({ params }: PageProps<"/conseils/[slug]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[420px]" />}>
      <Sheet params={params} />
    </Suspense>
  );
}

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

async function Sheet({ params }: { params: PageProps<"/conseils/[slug]">["params"] }) {
  const { slug } = await params;
  const { sheet, editable } = await getAdviceSheet(decodeURIComponent(slug));
  if (!sheet) notFound();
  const original = DEFAULT_SHEETS.find((s) => s.slug === sheet.slug);
  const modified = !!original && (original.body !== sheet.body || original.title !== sheet.title || original.summary !== sheet.summary);

  return (
    <>
      <section className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] text-subtle">
            <Link href="/conseils">Conseils</Link> · {themeLabel(sheet.theme)}
          </span>
          <h1 className="m-0 text-[28px] font-[650] tracking-[-0.025em]">{sheet.title}</h1>
        </div>
        {editable ? (
          <div className="mb-0.5 ml-auto flex gap-2">
            <ButtonLink href={`/conseils/${sheet.slug}/modifier`} variant="primary">
              Modifier la fiche
            </ButtonLink>
          </div>
        ) : null}
      </section>

      {editable ? null : <SetupSqlNotice />}

      <Card className="gap-4">
        {sheet.summary ? <p className="m-0 rounded-md bg-pin-soft px-3.5 py-2.5 text-[14.5px] font-[550] text-ink">{sheet.summary}</p> : null}
        <SheetBody body={sheet.body} />
        <p className="m-0 border-t border-line pt-3 text-xs text-subtle">
          Source : {sheet.source ?? "non précisée"}
          {modified ? " · modifiée par vous" : ""}
          {sheet.updatedAt && (modified || !sheet.builtin) ? ` · ${dateFmt.format(new Date(sheet.updatedAt))}` : ""}
        </p>
      </Card>

      {editable && (modified || !sheet.builtin) ? (
        <div className="flex flex-wrap gap-2">
          {modified ? (
            <form action={resetSheet}>
              <input type="hidden" name="slug" value={sheet.slug} />
              <Button type="submit" variant="ghost">
                Revenir au texte d’origine
              </Button>
            </form>
          ) : null}
          {!sheet.builtin ? (
            <form action={deleteSheet}>
              <input type="hidden" name="slug" value={sheet.slug} />
              <Button type="submit" variant="danger">
                Supprimer cette fiche
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
