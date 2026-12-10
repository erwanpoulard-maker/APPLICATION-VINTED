import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/empty-state";
import { IconCalendar, IconPlus } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { getAdviceLibrary } from "@/lib/data/advice";
import { AdviceIndex } from "./advice-index";
import { SetupSqlNotice } from "./setup-sql-notice";

export const metadata = { title: "Conseils" };

export default function AdvicePage() {
  return (
    <>
      <PageHeader
        title="Conseils"
        description="Vos guides rangés par thème, en version courte. Vous pouvez modifier chaque fiche ou en ajouter."
        actions={
          <>
            <ButtonLink href="/saisons">
              <IconCalendar size={16} />
              Calendrier des saisons
            </ButtonLink>
            <ButtonLink href="/conseils/nouvelle" variant="primary">
              <IconPlus />
              Nouvelle fiche
            </ButtonLink>
          </>
        }
      />
      <Suspense fallback={<Skeleton className="h-[420px]" />}>
        <Library />
      </Suspense>
    </>
  );
}

async function Library() {
  const { sheets, editable } = await getAdviceLibrary();
  return (
    <>
      {editable ? null : <SetupSqlNotice />}
      <AdviceIndex
        sheets={sheets.map(({ slug, theme, title, summary, body, tags }) => ({ slug, theme, title, summary, body, tags }))}
      />
    </>
  );
}
