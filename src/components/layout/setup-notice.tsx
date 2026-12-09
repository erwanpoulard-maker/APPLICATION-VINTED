import { IconAlert } from "@/components/ui/icons";

/** Affiché tant que la base Supabase n'est pas branchée (variables d'environnement absentes). */
export function SetupNotice() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f3ddb8] bg-[#fdf3e3] px-2.5 py-[3px] text-xs font-[550] text-[#8a4b08]">
      <IconAlert />
      Base de données non branchée · écrans vides
    </span>
  );
}
