import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getAdviceSheet } from "@/lib/data/advice";
import { SetupSqlNotice } from "../../setup-sql-notice";
import { SheetForm } from "../../sheet-form";

export const metadata = { title: "Modifier la fiche" };

export default function EditSheetPage({ params }: PageProps<"/conseils/[slug]/modifier">) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px]" />}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/conseils/[slug]/modifier">["params"] }) {
  const { slug } = await params;
  const { sheet, editable } = await getAdviceSheet(decodeURIComponent(slug));
  if (!sheet) notFound();
  return (
    <>
      <PageHeader title="Modifier la fiche" description={sheet.title} />
      {editable ? null : <SetupSqlNotice />}
      <SheetForm initial={sheet} />
    </>
  );
}
