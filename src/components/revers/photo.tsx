import { cn } from "@/components/ui/cn";

/** La photo d'un article, telle qu'elle a été prise. C'est le cadre autour qui décide de sa taille. */
export function Photo({ src, alt = "", className }: { src?: string | null; alt?: string; className?: string }) {
  if (!src) return <span className={cn("rv-sansphoto", className)}>Pas de photo</span>;
  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
  return <img src={src} alt={alt} loading="lazy" draggable={false} className={className} />;
}

/** Un article en petit, dans une liste. */
export function Vignette({ src, className, style }: { src?: string | null; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={cn("rv-vignette", className)} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé */}
      {src ? <img src={src} alt="" loading="lazy" draggable={false} /> : null}
    </span>
  );
}
