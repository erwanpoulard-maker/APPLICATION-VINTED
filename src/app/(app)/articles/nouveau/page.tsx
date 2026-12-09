import { PageHeader } from "@/components/ui/page-header";
import { ItemForm } from "../item-form";

export const metadata = { title: "Nouvel article" };

export default function NewItemPage() {
  return (
    <>
      <PageHeader
        title="Nouvel article"
        description="Le plus rapide reste d’importer la séance photo : les articles se créent tout seuls. Ici, saisie à la main ; le numéro est attribué automatiquement."
      />
      <ItemForm />
    </>
  );
}
