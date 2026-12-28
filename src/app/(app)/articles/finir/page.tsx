import { Suspense } from "react";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { lesNumeros } from "@/lib/data/numeros";
import { listItems } from "@/lib/data/queries";
import { proposerNumero } from "@/lib/domain/numero";
import { pieceDe } from "@/lib/revers/piece";
import { questionsDe } from "@/lib/revers/questions";
import { Finir } from "./finir";

export const metadata = { title: "Compléter un article" };

export default function FinirPage({ searchParams }: PageProps<"/articles/finir">) {
  return (
    <div className="rv-plein">
      <Suspense fallback={<div className="rv-poser bg-placeholder!" aria-hidden="true" />}>
        <Page searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Un seul article à la fois, celui qu'on a choisi : les autres attendent dans le tableau, sans gêner. */
async function Page({ searchParams }: { searchParams: PageProps<"/articles/finir">["searchParams"] }) {
  const { d } = await searchParams;
  if (typeof d !== "string") redirect("/articles?etape=finir&vue=tableau");
  const [rows, numeros] = await Promise.all([listItems(), lesNumeros()]);
  if (!rows) return <EmptyState title="Base de données non branchée" />;
  const pieces = rows.map(pieceDe);
  const piece = pieces.find((p) => p.code === d);
  const questions = piece ? questionsDe(piece).filter((q) => q !== "numero" || numeros.pret) : [];
  // Plus rien à demander (ou article introuvable) : sa fiche dit la suite.
  if (!piece || !questions.length) redirect(`/articles/${encodeURIComponent(d)}`);
  return <Finir piece={piece} tous={pieces} questions={questions} idee={proposerNumero(numeros.articles, piece.id)} />;
}
