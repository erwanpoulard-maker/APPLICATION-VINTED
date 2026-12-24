import { ViewTransition } from "react";

/**
 * Passage d'une page à l'autre : la nouvelle arrive en biais, à l'angle du V du logo.
 * Un « template » est recréé à chaque changement de page, ce qui déclenche l'entrée et la sortie.
 * Sans prise en charge du navigateur, la page change simplement.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="rv-arrive" exit="rv-sort" default="none">
      <div className="rv-corps">{children}</div>
    </ViewTransition>
  );
}
