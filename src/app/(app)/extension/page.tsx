import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { InstallGuide } from "./install-guide";

export const metadata = { title: "Extension Vinted" };

const USE = [
  "Soyez connecté à Vinted dans ce même Chrome.",
  "Dans Vendia, ouvrez la fiche de l’article et cliquez sur « Poster sur Vinted ».",
  "Vinted s’ouvre dans un nouvel onglet et se remplit tout seul : photos, titre, description, catégorie, marque, taille, état, couleur et prix. Ne touchez à rien pendant les quelques secondes du remplissage.",
  "Le cadre Vendia, en bas à droite, affiche « Tout est rempli » ou nomme les champs à compléter vous-même.",
  "Relisez, puis cliquez vous-même sur « Ajouter ». Revenez dans Vendia et cliquez « Marquer en vente ».",
  "Ou bien « Mettre en brouillon sur Vinted » : tout se remplit et le brouillon s’enregistre, sans rien publier. Vous le publiez plus tard depuis vos brouillons Vinted, et la fiche Vendia affiche « Brouillon sur Vinted ».",
  "Pour répondre à un acheteur : dans la conversation Vinted, sélectionnez son message et cliquez « Préparer la réponse dans Vendia ». Vendia s’ouvre avec la bonne réponse ; « Mettre dans Vinted » la place dans la case. Relisez, puis appuyez sur Envoyer.",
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

      <div className="flex flex-wrap gap-4">
        <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
          <Card>
            <CardTitle>S’en servir, pour chaque article</CardTitle>
            <ol className="m-0 flex flex-col gap-2 pl-5 text-sm">
              {USE.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ol>
          </Card>
          <Card>
            <CardTitle>Ce qu’elle fait, et ce qu’elle ne fait pas</CardTitle>
            <ul className="m-0 flex flex-col gap-2 pl-5 text-sm">
              <li>Elle ne fait rien tant que vous ne cliquez pas sur « Poster sur Vinted » dans Vendia.</li>
              <li>Elle ne clique jamais sur « Ajouter » : c’est toujours vous qui publiez. En mode brouillon, elle clique seulement « Sauvegarder le brouillon ».</li>
              <li>Elle ne lit pas vos mots de passe ni vos cookies Vinted, et n’envoie rien à Vinted elle-même.</li>
              <li>Elle ne republie pas et ne tourne pas en arrière-plan. Elle n’envoie jamais de message : quand vous cliquez « Mettre dans Vinted » sur une réponse, elle l’écrit dans la case de la conversation, et c’est vous qui appuyez sur Envoyer.</li>
              <li>Sur une conversation Vinted, son petit cadre « Vendia » prend seulement le texte que vous avez sélectionné, quand vous cliquez dessus. Elle ne lit pas vos conversations toute seule.</li>
              <li>L’annonce reçue reste sur ce PC, dans Chrome, jusqu’au prochain envoi.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
