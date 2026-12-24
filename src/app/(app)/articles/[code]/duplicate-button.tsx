"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { duplicateItem } from "../duplicate-actions";

/** « J'en ai un autre » : nouvelle fiche identique, sans les photos. */
export function DuplicateButton({ itemId, code }: { itemId: string; code: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        disabled={pending}
        title={`Crée une nouvelle fiche avec tout ce qui est écrit sur ${code} (sans les photos), pour un deuxième exemplaire que vous avez vraiment.`}
        onClick={() =>
          start(async () => {
            const res = await duplicateItem(itemId);
            if (res?.error) setError(res.error);
          })
        }
      >
        {pending ? "Copie…" : "J’en ai un autre"}
      </Button>
      {error ? <span className="self-center text-xs text-danger">{error}</span> : null}
    </>
  );
}
