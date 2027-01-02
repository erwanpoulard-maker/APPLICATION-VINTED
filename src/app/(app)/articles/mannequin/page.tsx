import { Suspense } from "react";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listerMannequin, MANNEQUIN_NOT_READY } from "@/lib/data/mannequin";
import { loadSizeGuides } from "@/lib/sizing/for-item";
import { createClient } from "@/lib/supabase/server";
import { avecCodes, lireCodes } from "../vue";
import { Atelier } from "./atelier";

/** Pour regarder les photos de plusieurs articles d'un coup. */
export const maxDuration = 60;

export const metadata = { title: "Photos mannequin" };

export default function MannequinPage({ searchParams }: PageProps<"/articles/mannequin">) {
  return (
    <>
      <PageHeader title="Photos mannequin" description="Cochez vos articles : la photo de face, la photo de dos et les mesures partent à votre Gemini, et les photos avec mannequin reviennent ici." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Articles searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Articles({ searchParams }: { searchParams: PageProps<"/articles/mannequin">["searchParams"] }) {
  const codes = lireCodes((await searchParams).d).slice(0, 100);
  const [r, guides] = await Promise.all([listerMannequin(codes), createClient().then((c) => (c ? loadSizeGuides(c) : null))]);
  if (!r) return <EmptyState title="Base de données non branchée" />;
  if (!r.pret) return <EmptyState title="Encore une étape">{MANNEQUIN_NOT_READY}</EmptyState>;
  if (!r.articles.length) return <EmptyState title="Aucun article à préparer">Importez des photos, ou choisissez des articles dans « Tous les articles ».</EmptyState>;
  return <Atelier guides={guides} choisis={codes.length > 0} articles={r.articles} prompt={r.prompt} page={codes.length ? avecCodes("/articles/mannequin", codes) : "/articles/mannequin"} />;
}
