"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { poster } from "@/lib/sourcing/session";

/** L'étude d'un objet, en deux temps : l'équipe, puis le contre-expert. Rend ce que l'IA a coûté, en centimes. */
export async function etudier(id: string, dire: (texte: string) => void): Promise<number> {
  dire("le sourceur, l’analyste prix et le contrôleur cherchent");
  await poster("/api/recherche/fiche", { id, etape: 1 });
  dire("le contre-expert refait les chiffres");
  return (await poster<{ iaCents: number }>("/api/recherche/fiche", { id, etape: 2 })).iaCents;
}

export function LancerEtude({ id, dejaFaite }: { id: string; dejaFaite: boolean }) {
  const router = useRouter();
  const [travail, setTravail] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const lancer = async () => {
    setErreur(null);
    try {
      await etudier(id, setTravail);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L’étude n’a pas abouti, réessayez.");
    } finally {
      setTravail(null);
      router.refresh();
    }
  };
  return (
    <div className="grid gap-2">
      {travail ? (
        <p className="ds-suivi" role="status">
          <span className="rv-tourne" />
          Étude en cours : {travail}. Gardez cette page ouverte, comptez quelques minutes.
        </p>
      ) : (
        <Button className="w-fit" onClick={() => void lancer()}>
          {dejaFaite ? "Refaire l’étude" : "Faire étudier par l’équipe"}
        </Button>
      )}
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
