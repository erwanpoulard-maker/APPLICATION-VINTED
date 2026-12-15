import type { ReactNode } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ExtensionStatus } from "./extension-status";

export const metadata = { title: "Extension Vinted" };

const INSTALL: { title: string; body: ReactNode }[] = [
  {
    title: "Téléchargez l’extension",
    body: (
      <>
        Cliquez sur le bouton vert « Télécharger l’extension » ci-dessus. Le fichier <b>pli-extension.zip</b> arrive dans votre dossier
        Téléchargements.
      </>
    ),
  },
  {
    title: "Décompressez-la à un endroit où elle restera",
    body: (
      <>
        Ouvrez l’Explorateur de fichiers (touches <b>Windows + E</b>), allez dans <b>Téléchargements</b>, faites un clic droit sur
        pli-extension.zip puis <b>Extraire tout…</b>. Choisissez par exemple le dossier <b>Documents</b> et cliquez sur <b>Extraire</b>. Un
        dossier <b>pli-extension</b> apparaît. Ne le supprimez pas ensuite : Chrome le relit à chaque démarrage.
      </>
    ),
  },
  {
    title: "Ouvrez la page des extensions de Chrome",
    body: (
      <>
        Dans Chrome, cliquez dans la barre d’adresse, tapez <b>chrome://extensions</b> et appuyez sur Entrée. (Avec Microsoft Edge, tapez{" "}
        <b>edge://extensions</b>.)
      </>
    ),
  },
  {
    title: "Activez le « Mode développeur »",
    body: <>C’est un interrupteur en haut à droite de la page (dans Edge, en bas à gauche). Il sert seulement à installer une extension depuis un dossier.</>,
  },
  {
    title: "Chargez le dossier",
    body: (
      <>
        Cliquez sur <b>Charger l’extension non empaquetée</b>, ouvrez le dossier <b>pli-extension</b> (celui qui contient le fichier
        manifest.json), puis cliquez sur <b>Sélectionner un dossier</b>. La carte « Pli · Remplir l’annonce Vinted » apparaît.
      </>
    ),
  },
  {
    title: "Épinglez-la (facultatif)",
    body: <>Cliquez sur l’icône en forme de pièce de puzzle à droite de la barre d’adresse, puis sur la punaise à côté de Pli.</>,
  },
  {
    title: "Rechargez Pli",
    body: <>Appuyez sur F5 sur cette page : l’indicateur en haut doit passer au vert. Le bouton « Poster sur Vinted » des fiches est alors actif.</>,
  },
];

const USE = [
  "Soyez connecté à Vinted dans ce même Chrome.",
  "Dans Pli, ouvrez la fiche de l’article et cliquez sur « Poster sur Vinted ».",
  "Vinted s’ouvre dans un nouvel onglet et se remplit tout seul : photos, titre, description, catégorie, marque, taille, état, couleur et prix. Ne touchez à rien pendant les quelques secondes du remplissage.",
  "Le cadre Pli, en bas à droite, affiche « Tout est rempli » ou nomme les champs à compléter vous-même.",
  "Relisez, puis cliquez vous-même sur « Ajouter ». Revenez dans Pli et cliquez « Marquer en vente ».",
  "Ou bien « Mettre en brouillon sur Vinted » : tout se remplit et le brouillon s’enregistre, sans rien publier. Vous le publiez plus tard depuis vos brouillons Vinted, et la fiche Pli affiche « Brouillon sur Vinted ».",
  "Pour répondre à un acheteur : dans la conversation Vinted, sélectionnez son message et cliquez « Préparer la réponse dans Pli ». Pli s’ouvre avec la bonne réponse ; « Mettre dans Vinted » la place dans la case. Relisez, puis appuyez sur Envoyer.",
];

export default function ExtensionPage() {
  return (
    <>
      <PageHeader
        title="Extension Vinted"
        description="Une petite extension pour Chrome : « Poster sur Vinted » ouvre la page Vendre et la remplit avec l’annonce préparée dans Pli. Vous gardez le dernier clic."
        actions={
          <a
            href="/pli-extension.zip"
            download
            className="inline-flex h-[38px] items-center rounded-md bg-pin px-3.5 text-sm font-[550] text-white no-underline shadow-button hover:bg-pin-hover"
          >
            Télécharger l’extension
          </a>
        }
      />

      <div className="flex flex-wrap gap-4">
        <Card className="min-w-0 flex-[3_1_520px]">
          <CardTitle aside={<ExtensionStatus />}>Installer, une seule fois (environ 5 minutes)</CardTitle>
          <ol className="m-0 flex list-none flex-col gap-4 p-0">
            {INSTALL.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[32px_1fr] gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sunken text-sm font-[650]">{i + 1}</span>
                <div className="flex flex-col gap-1">
                  <b className="text-[15px] font-[600]">{s.title}</b>
                  <p className="m-0 text-sm text-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="m-0 mt-5 text-sm text-subtle">
            Au démarrage, Chrome peut proposer de « désactiver les extensions en mode développeur » : c’est normal pour une extension installée
            depuis un dossier. Cliquez sur la croix pour garder Pli. Pour une nouvelle version : téléchargez-la, remplacez le dossier
            pli-extension, puis cliquez sur la flèche ronde de la carte Pli dans chrome://extensions.
          </p>
        </Card>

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
              <li>Elle ne fait rien tant que vous ne cliquez pas sur « Poster sur Vinted » dans Pli.</li>
              <li>Elle ne clique jamais sur « Ajouter » : c’est toujours vous qui publiez. En mode brouillon, elle clique seulement « Sauvegarder le brouillon ».</li>
              <li>Elle ne lit pas vos mots de passe ni vos cookies Vinted, et n’envoie rien à Vinted elle-même.</li>
              <li>Elle ne republie pas et ne tourne pas en arrière-plan. Elle n’envoie jamais de message : quand vous cliquez « Mettre dans Vinted » sur une réponse, elle l’écrit dans la case de la conversation, et c’est vous qui appuyez sur Envoyer.</li>
              <li>Sur une conversation Vinted, son petit cadre « Pli » prend seulement le texte que vous avez sélectionné, quand vous cliquez dessus. Elle ne lit pas vos conversations toute seule.</li>
              <li>L’annonce reçue reste sur ce PC, dans Chrome, jusqu’au prochain envoi.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
