import { IconAlert } from "@/components/ui/icons";

/** Affiché tant que la base Supabase n'est pas branchée (variables d'environnement absentes). */
export function SetupNotice() {
  return (
    <span className="inline-flex items-center gap-1.5 border border-warn-line bg-warn-soft px-2.5 py-[3px] text-xs font-bold text-warn-ink">
      <IconAlert />
      Base de données non branchée · écrans vides
    </span>
  );
}
