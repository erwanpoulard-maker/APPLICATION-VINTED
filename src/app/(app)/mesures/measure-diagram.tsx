import { useId } from "react";
import type { MeasureKey } from "@/lib/catalog/vinted";

type Shape = "haut" | "bas" | "pieds" | "sac";

/** Silhouette à dessiner d'après les mesures de la catégorie. */
export function shapeFor(keys: string[]): Shape {
  if (keys.includes("longueur_semelle")) return "pieds";
  if (keys.includes("profondeur")) return "sac";
  if (keys.includes("aisselle_aisselle")) return "haut";
  return "bas";
}

const OUTLINE: Record<Shape, React.ReactNode> = {
  haut: <path d="M22 6 L12 10 L4 22 L12 27 L16 22 L16 58 L48 58 L48 22 L52 27 L60 22 L52 10 L42 6 Q32 13 22 6 Z" />,
  bas: <path d="M16 4 L48 4 L52 60 L37 60 L32 25 L27 60 L12 60 Z" />,
  pieds: <path d="M6 42 L6 31 Q8 22 20 25 L34 29 Q50 31 58 39 L58 44 L6 44 Z" />,
  sac: (
    <>
      <rect x="12" y="24" width="40" height="30" rx="3" />
      <path d="M22 24 Q22 12 32 12 Q42 12 42 24" />
    </>
  ),
};

/** Flèche de la mesure : [x1, y1, x2, y2] dans un carré de 64. */
const ARROWS: Record<Shape, Partial<Record<MeasureKey, [number, number, number, number]>>> = {
  haut: {
    aisselle_aisselle: [17, 27, 47, 27],
    longueur: [40, 10, 40, 57],
    manche: [47, 8, 57, 21],
    epaules: [21, 4, 43, 4],
    tour_taille: [17, 42, 47, 42],
  },
  bas: {
    tour_taille: [16, 7, 48, 7],
    hanches: [15, 16, 49, 16],
    longueur: [58, 4, 58, 60],
    entrejambe: [33, 27, 36, 58],
    cuisse: [14, 26, 30, 26],
    bas_jambe: [38, 57, 51, 57],
  },
  pieds: { longueur_semelle: [7, 52, 57, 52] },
  sac: { largeur: [12, 59, 52, 59], hauteur: [57, 24, 57, 54], profondeur: [52, 54, 61, 47] },
};

/** Petit schéma : la silhouette du vêtement et, en vert, où prendre la mesure. */
export function MeasureDiagram({ measure, shape, size = 56 }: { measure: MeasureKey; shape: Shape; size?: number }) {
  const id = useId();
  const arrow = ARROWS[shape][measure] ?? (measure === "longueur" ? ARROWS.haut.longueur : null);
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0 rounded-md bg-sunken">
      <defs>
        <marker id={`${id}-a`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="#0e6b4f" />
        </marker>
      </defs>
      <g fill="#fff" stroke="#9aa39f" strokeWidth="1.6" strokeLinejoin="round">
        {OUTLINE[shape]}
      </g>
      {arrow ? (
        <line
          x1={arrow[0]}
          y1={arrow[1]}
          x2={arrow[2]}
          y2={arrow[3]}
          stroke="#0e6b4f"
          strokeWidth="2.6"
          strokeLinecap="round"
          markerStart={`url(#${id}-a)`}
          markerEnd={`url(#${id}-a)`}
        />
      ) : null}
    </svg>
  );
}
