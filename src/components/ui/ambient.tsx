import { cn } from "./cn";

/** Fond « aurore » : trois halos de couleur qui dérivent très lentement derrière le contenu. Purement décoratif. */
export function Ambient({ dark = false }: { dark?: boolean }) {
  return (
    <div className={cn("vd-ambient", dark && "vd-ambient-dark")} aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}
