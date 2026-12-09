import { Button } from "@/components/ui/button";
import { Card, CardTitle, Kpi } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import type { DisplayStatus } from "@/lib/domain/status";

export const metadata = { title: "Guide de style" };

const COLORS = [
  ["Fond", "#F6F7F5", "bg-ground"],
  ["Surface", "#FFFFFF", "bg-surface"],
  ["Encre", "#0F1712", "bg-ink"],
  ["Texte secondaire", "#66706A", "bg-subtle"],
  ["Pin (accent unique)", "#0E6B4F", "bg-pin"],
  ["Pin survol", "#0A5940", "bg-pin-hover"],
  ["Pin doux", "#E4F2EB", "bg-pin-soft"],
  ["Forêt (menu)", "#0F1A15", "bg-forest"],
] as const;

const STATUSES: DisplayStatus[] = ["brouillon", "photos_a_valider", "pret", "publie", "a_reexaminer", "reserve", "en_pause", "vendu", "expedie", "termine"];

export default function StylePage() {
  return (
    <>
      <PageHeader
        title="Guide de style"
        description="La charte « Atelier » de la maquette : fond clair, menu sombre, un seul vert profond en accent. Les statuts combinent toujours couleur, icône et mot."
      />
      <Card>
        <CardTitle>Couleurs</CardTitle>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
          {COLORS.map(([name, hex, cls]) => (
            <div key={name} className="flex flex-col gap-1.5">
              <span className={`h-14 rounded-md border border-line ${cls}`} />
              <span className="text-[13px] font-[550]">{name}</span>
              <span className="font-mono text-xs text-subtle">{hex}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardTitle aside="Geist et Geist Mono, chiffres tabulaires">Typographie</CardTitle>
        <p className="m-0 text-[28px] font-[650] tracking-[-0.025em]">Titre de page 28</p>
        <p className="m-0 text-[15px] font-semibold">Titre de carte 15</p>
        <p className="m-0 text-sm">Texte courant 14 : Pull col V à losanges bleus, coton Pima.</p>
        <p className="m-0 font-mono text-[13px] text-subtle">A-0026 · 09/12/2026 08:18:49</p>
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
          <Kpi label="Exemple de compteur" value="0" hint="les vrais chiffres sont sur le tableau de bord" />
          <Kpi dark label="Exemple de compteur sombre" value="0 €" hint="aucune donnée inventée" />
        </div>
      </Card>
    </>
  );
}
