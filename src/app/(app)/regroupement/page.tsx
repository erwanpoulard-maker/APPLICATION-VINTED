import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconGroups, IconImport } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Regroupement" };

const ACTIONS = [
  ["Déplacer", "glisser une photo vers un autre vêtement"],
  ["Fusionner", "réunir deux séries en un seul vêtement"],
  ["Séparer ici", "créer un nouveau vêtement à partir d’une photo"],
  ["Principale", "choisir la photo de couverture"],
  ["Réordonner", "changer l’ordre des photos"],
  ["Corbeille", "écarter une photo floue ou en double, restaurable"],
] as const;

export default function GroupingPage() {
  return (
    <>
      <PageHeader
        title="Confirmez vos articles"
        description="Les photos importées sont triées par date de prise de vue puis réparties dans les articles de la séance, dans l’ordre de saisie. Rien n’est rattaché sans votre validation."
      />
      <EmptyState
        icon={<IconGroups />}
        title="Aucun groupe à confirmer"
        action={
          <ButtonLink href="/importer" variant="primary">
            <IconImport size={16} />
            Importer une séance
          </ButtonLink>
        }
      >
        Après un import, chaque série de photos apparaît ici à côté de l’article de même rang. Les séries incertaines sont signalées en orange.
      </EmptyState>
      <Card>
        <CardTitle aside="arrive en V1, avec glisser-déposer et raccourcis clavier">Ce que vous pourrez faire</CardTitle>
        <ul className="m-0 grid list-none gap-2 p-0 text-sm sm:grid-cols-2">
          {ACTIONS.map(([name, what]) => (
            <li key={name}>
              <span className="font-[550]">{name}</span> <span className="text-subtle">· {what}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
