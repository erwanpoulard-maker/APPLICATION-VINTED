import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { listItems } from "@/lib/data/queries";
import { pieceDe } from "@/lib/revers/piece";
import { Finir } from "./finir";

export const metadata = { title: "Finir les articles" };

export default function FinirPage({ searchParams }: PageProps<"/articles/finir">) {
  return (
    <div className="rv-plein">
      <Suspense fallback={<div className="rv-poser bg-placeholder!" aria-hidden="true" />}>
        <Page searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Page({ searchParams }: { searchParams: PageProps<"/articles/finir">["searchParams"] }) {
  const { d } = await searchParams;
  const rows = await listItems();
  if (!rows) return <EmptyState title="Base de données non branchée" />;
  return <Finir pieces={rows.map(pieceDe)} debut={typeof d === "string" ? d : null} />;
}
