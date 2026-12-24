import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { InstallGuide } from "./install-guide";

export const metadata = { title: "Extension Vinted" };

const USE = [
  "Soyez connecté à Vinted dans ce même Chrome.",
  "Dans Vendia, ouvrez la fiche de l’article et cliquez sur « Poster sur Vinted ».",
  "Vinted s’ouvre dans un nouvel onglet et se remplit tout seul : photos, titre, description, catégorie, marque, taille, état, couleur et prix. Ne touchez à rien pendant les quelques secondes du remplissage.",
  "Le cadre Vendia, en bas à droite, affiche « Tout est rempli » ou nomme les champs à compléter vous-même.",
  "Relisez, puis cliquez vous-même sur « Ajouter ». Revenez dans Vendia et cliquez « Marquer en vente ».",
  "Ou bien « Mettre en brouillon sur Vinted » : tout se remplit et le brouillon s’enregistre, sans rien publier. Vous le publiez plus tard depuis vos brouillons Vinted, et la fiche Vendia affiche « Brouillon sur Vinted ».",
];

export default function ExtensionPage() {
  return (
    <>
      <PageHeader
        title="Extension Vinted"
        description="Une petite extension pour Chrome, à installer une seule fois : elle remplit la page Vendre de Vinted avec l’annonce préparée dans Vendia. Vous gardez le dernier clic."
      />
      <Card>
        <CardTitle>Installation</CardTitle>
        <InstallGuide />
      </Card>

      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-2">
        <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-12">
          <Card>
            <CardTitle>S’en servir, pour chaque article</CardTitle>
            <ol className="m-0 flex max-w-[62ch] flex-col gap-3 pl-6">
              {USE.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ol>
          </Card>
          <Card>
            <CardTitle>Ce qu’elle fait, et ce qu’elle ne fait pas</CardTitle>
            <ul className="m-0 flex max-w-[62ch] flex-col gap-3 pl-6">
              <li>Elle ne fait rien tant que vous ne cliquez pas sur « Poster sur Vinted » dans Vendia.</li>
              <li>Elle ne clique jamais sur « Ajouter » : c’est toujours vous qui publiez. En mode brouillon, elle clique seulement « Sauvegarder le brouillon ».</li>
              <li>Elle ne lit pas vos mots de passe ni vos cookies Vinted, et n’envoie rien à Vinted elle-même.</li>
              <li>Elle ne republie pas et ne fait rien en arrière-plan sur Vinted. Elle ne touche pas à vos messages Vinted.</li>
              <li>L’annonce reçue reste sur ce PC, dans Chrome, jusqu’au prochain envoi.</li>
              <li>
                Recherche de produits : sur Temu et sur une recherche Vinted, un bouton bleu note les produits ou les prix <em>affichés</em>, seulement quand vous cliquez. Vendia les récupère dans « Trouver des produits ».
              </li>
              <li>
                Suivi du stock : pour les produits Temu que vous gardez (page « Suivi du stock »), elle relit leur page Temu toutes les quelques heures tant que Chrome est ouvert, et prévient Vendia quand votre taille ou le produit n’est plus en stock. Elle n’achète rien et ne clique sur rien. Si Temu
                demande une vérification, elle s’arrête et vous prévient : c’est vous qui la faites.
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
