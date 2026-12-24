import type { Piece } from "@/lib/revers/piece";
import { cn } from "@/components/ui/cn";

/** Le vêtement posé sur sa couleur. Pas encore détouré : sa photo entière, bien droite, dans un cadre blanc. */
export function Vetement({ piece: p, className }: { piece: Pick<Piece, "img" | "aDetourer">; className?: string }) {
  if (!p.img) return <span className={cn("rv-sansphoto", className)}>Pas de photo</span>;
  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
  return <img src={p.img} alt="" loading="lazy" draggable={false} className={cn(p.aDetourer && "rv-entiere", className)} />;
}
