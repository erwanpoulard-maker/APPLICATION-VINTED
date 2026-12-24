import { cn } from "@/components/ui/cn";
import { teinte } from "@/lib/revers/champs";
import type { Vue } from "@/lib/revers/vues";

/** Un article en petit, sur sa couleur. `secours` : la vignette d'origine quand la vue manque. */
export function Vignette({ vue, secours, className }: { vue?: Vue; secours?: string | null; className?: string }) {
  const src = vue?.mini ?? secours;
  const decoupe = !!vue?.mini && !vue.aDetourer;
  return (
    <span className={cn("rv-vignette", !decoupe && "rv-pleine", className)} style={vue ? teinte(vue.champ) : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
      {src ? <img src={src} alt="" loading="lazy" /> : null}
    </span>
  );
}
