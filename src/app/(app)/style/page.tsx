import { Button } from "@/components/ui/button";
import { Card, CardTitle, Kpi } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import type { DisplayStatus } from "@/lib/domain/status";

export const metadata = { title: "Guide de style" };

const COLORS = [
  ["Klein, la couleur du logo", "#1D33F0", "bg-pin"],
  ["Encre", "#0A0A14", "bg-ink"],
  ["Blanc crème, le fond", "#FEFDF9", "bg-surface"],
  ["Crème, les aplats", "#F7F4EC", "bg-sunken"],
  ["Rouge", "#FF4B1F", "bg-rouge"],
  ["Rose", "#FFB0D0", "bg-rose"],
  ["Jaune", "#FFD91A", "bg-jaune"],
  ["Lilas", "#C7B5FF", "bg-lilas"],
  ["Ciel", "#B9D3FF", "bg-ciel"],
] as const;

const STATUSES: DisplayStatus[] = ["brouillon", "photos_a_valider", "pret", "publie", "a_reexaminer", "reserve", "en_pause", "vendu", "expedie", "termine"];

export default function StylePage() {
  return (
    <>
      <PageHeader
        title="Guide de style"
        description="« Le revers » : un blanc crème, un seul bleu, l’encre, vos vraies photos, et le coin plié du logo. Le jaune veut toujours dire « à remplir »."
      />
      <Card>
        <CardTitle>Couleurs</CardTitle>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
          {COLORS.map(([name, hex, cls]) => (
            <div key={name} className="flex flex-col gap-1.5">
              <span className={`h-24 border border-line ${cls}`} />
              <span className="text-sm font-bold">{name}</span>
              <span className="text-xs text-subtle">{hex}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardTitle aside="Special Gothic Expanded One et Special Gothic">Typographie</CardTitle>
        <p className="rv-titre">Titre de page</p>
        <p className="rv-h2 mt-6">Titre de rubrique</p>
        <p className="m-0 mt-3">Texte courant : Pull col V à losanges bleus, coton Pima.</p>
      </Card>
      <Card>
        <CardTitle>Statuts</CardTitle>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
        </div>
      </Card>
      <Card>
        <CardTitle>Boutons et indicateurs</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary">Action principale</Button>
          <Button>Action secondaire</Button>
          <Button variant="ghost">Discrète</Button>
          <Button variant="danger">Vider la corbeille</Button>
        </div>
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          <Kpi label="Exemple de compteur" value="0" hint="les vrais chiffres sont sur l’accueil" />
          <Kpi dark label="Exemple de compteur en bleu" value="0 €" hint="aucune donnée inventée" />
        </div>
      </Card>
    </>
  );
}
