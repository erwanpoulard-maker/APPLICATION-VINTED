import { ViewTransition } from "react";

/**
 * Transition entre deux pages : l'ancienne part vite, la nouvelle monte en se nettoyant d'un flou.
 * Un « template » est recréé à chaque changement de page, ce qui déclenche l'entrée et la sortie.
 * Sans prise en charge du navigateur, la page change simplement, comme avant.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="vd-page-in" exit="vd-page-out" default="none">
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </ViewTransition>
  );
}
