"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { dire } from "@/components/ui/toast";
import { reprendreArticles } from "../supprimer-actions";

/** L'article revient dans la liste, tel qu'il était. */
export function Reprendre({ itemId }: { itemId: string }) {
  const [enCours, start] = useTransition();
  return (
    <Button
      type="button"
      disabled={enCours}
      onClick={() =>
        start(async () => {
          const r = await reprendreArticles([itemId]).catch(() => ({ error: "Connexion perdue : rien n’a changé." }));
          dire(r.error ?? "Il est de retour dans vos articles.");
        })
      }
    >
      {enCours ? "Un instant" : "Reprendre"}
    </Button>
  );
}
