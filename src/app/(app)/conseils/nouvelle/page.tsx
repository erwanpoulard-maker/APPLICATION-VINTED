import { PageHeader } from "@/components/ui/page-header";
import { SheetForm } from "../sheet-form";

export const metadata = { title: "Nouvelle fiche" };

export default function NewSheetPage() {
  return (
    <>
      <PageHeader title="Nouvelle fiche" description="Notez un conseil que vous voulez garder sous la main. Court et direct, c’est le plus utile." />
      <SheetForm />
    </>
  );
}
