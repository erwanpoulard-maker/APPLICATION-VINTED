"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { dire } from "@/components/ui/toast";
import { saveBackgroundPrompt } from "../../articles/background-actions";

/** Votre prompt, un seul, gardé tel que vous l'écrivez. */
export function MonPrompt({ depart }: { depart: string }) {
  const router = useRouter();
  const [texte, setTexte] = useState(depart);
  const [garde, setGarde] = useState(depart);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const enregistrer = async () => {
    setOccupe(true);
    const r = await saveBackgroundPrompt(texte).catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }));
    setOccupe(false);
    setErreur(r.error ?? null);
    if (r.error) return;
    setGarde(texte);
    dire("Prompt enregistré.");
    router.refresh();
  };

  return (
    <form
      className="ds-prompt"
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <label htmlFor="ds-prompt">Votre prompt</label>
      <textarea id="ds-prompt" rows={8} maxLength={8000} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Écrivez ici ce que Gemini doit faire de la photo." />
      <p className="ds-note">Envoyé mot pour mot, avec la vraie photo de l’objet. Vendia n’y ajoute rien.</p>
      <div className="ds-boutons">
        <Button type="submit" variant="primary" disabled={occupe || !texte.trim() || texte === garde}>
          {texte === garde && garde ? "Enregistré" : "Enregistrer"}
        </Button>
        <Button
          type="button"
          disabled={!texte.trim()}
          onClick={() =>
            void navigator.clipboard.writeText(texte).then(
              () => dire("Prompt copié."),
              () => setErreur("La copie n’a pas marché. Sélectionnez le texte à la main."),
            )
          }
        >
          Copier
        </Button>
      </div>
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
    </form>
  );
}
