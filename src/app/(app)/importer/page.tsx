import { PageHeader } from "@/components/ui/page-header";
import { ImportAnalyzer } from "./import-analyzer";

export const metadata = { title: "Importer des photos" };

export default function ImportPage() {
  return (
    <>
      <PageHeader
        title="Importer une séance photo"
        description="Glissez le dossier reçu par LocalSend. Les dates de prise de vue sont lues avant toute compression, la position GPS n’est jamais conservée et vos originaux restent sur votre PC."
      />
      <ImportAnalyzer />
    </>
  );
}
