import { Suspense } from "react";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listerMannequin, MANNEQUIN_NOT_READY } from "@/lib/data/mannequin";
import { avecCodes, lireCodes } from "../vue";
import { Atelier } from "./atelier";

export const metadata = { title: "Photos mannequin" };

export default function MannequinPage({ searchParams }: PageProps<"/articles/mannequin">) {
  return (
    <>
      <PageHeader title="Photos mannequin" description="Votre Gemini crée deux photos portées, de face et de dos, à partir de l’avant, de l’arrière et des mesures. Vous comparez, puis vous choisissez." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Articles searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Articles({ searchParams }: { searchParams: PageProps<"/articles/mannequin">["searchParams"] }) {
  const codes = lireCodes((await searchParams).d).slice(0, 100);
  const r = await listerMannequin(codes);
  if (!r) return <EmptyState title="Base de données non branchée" />;
  if (!r.pret) return <EmptyState title="Encore une étape">{MANNEQUIN_NOT_READY}</EmptyState>;
  if (!r.articles.length) return <EmptyState title="Aucun article à préparer">Importez des photos, ou choisissez des articles dans « Tous les articles ».</EmptyState>;
  return <Atelier articles={r.articles} prompt={r.prompt} page={codes.length ? avecCodes("/articles/mannequin", codes) : "/articles/mannequin"} />;
}
