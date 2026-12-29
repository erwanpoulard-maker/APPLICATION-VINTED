import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SheetBody } from "@/components/advice/sheet-body";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/empty-state";
import { DEFAULT_SHEETS } from "@/lib/advice/defaults";
import { ADVICE_THEMES, themeLabel } from "@/lib/advice/themes";
import { couleurs } from "@/lib/revers/champs";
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
      <article className="rv-plein rv-lecture">
        <header className="rv-revers" style={couleurs(Math.max(0, ADVICE_THEMES.findIndex((t) => t.key === sheet.theme)))}>
          <Link href="/conseils" className="rv-lien">
            Tous les conseils
          </Link>
          <div>
            <p>{themeLabel(sheet.theme)}</p>
            <h1>{sheet.title}</h1>
          </div>
        </header>
        <div className="rv-texte">
          {editable ? null : <SetupSqlNotice />}
          {sheet.summary ? <p className="rv-chapo">{sheet.summary}</p> : null}
          <SheetBody body={sheet.body} />
          <p className="m-0 mt-4 text-sm text-subtle">
            Source : {sheet.source ?? "non précisée"}
            {modified ? ", modifiée par vous" : ""}
            {sheet.updatedAt && (modified || !sheet.builtin) ? `, ${dateFmt.format(new Date(sheet.updatedAt))}` : ""}
          </p>
          {editable ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-3">
              <ButtonLink href={`/conseils/${sheet.slug}/modifier`} variant="primary">
                Modifier la fiche
              </ButtonLink>
              {modified ? (
                <form action={resetSheet}>
                  <input type="hidden" name="slug" value={sheet.slug} />
                  <button type="submit" className="rv-lien">
                    Revenir au texte d’origine
                  </button>
                </form>
              ) : null}
              {!sheet.builtin ? (
                <form action={deleteSheet}>
                  <input type="hidden" name="slug" value={sheet.slug} />
                  <button type="submit" className="rv-lien text-danger">
                    Supprimer cette fiche
                  </button>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>
      </article>
    </>
  );
}
