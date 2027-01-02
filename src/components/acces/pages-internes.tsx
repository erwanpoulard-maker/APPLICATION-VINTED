import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { Skeleton } from "@/components/ui/empty-state";
import { getAcces } from "@/lib/acces/acces";

/** Pages réservées au propriétaire de Vendia : les autres comptes tombent sur « Rien ici ». */
export function PagesInternes({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Verifier>{children}</Verifier>
    </Suspense>
  );
}

async function Verifier({ children }: { children: ReactNode }) {
  if (!(await getAcces()).interne) notFound();
  return children;
}
