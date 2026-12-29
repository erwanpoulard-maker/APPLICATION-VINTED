"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { enJpeg, enPng } from "@/lib/sourcing/images";
import { poster } from "@/lib/sourcing/session";
import type { AEnvoyer } from "./envoi-gemini";

const MAX_IMAGE = 1600;
const MAX_VIGNETTE = 400;

/** Le même copier-coller, fait par vous : sur le téléphone, ou si l'extension ne peut pas. */
export function ALaMain({ objet, prompt }: { objet: AEnvoyer; prompt: string }) {
  const router = useRouter();
  const choisir = useRef<HTMLInputElement>(null);
  const [fait, setFait] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const adresse = `/api/recherche/photo?id=${objet.id}${objet.source ? `&source=${objet.source}` : ""}`;

  const essayer = async (geste: () => Promise<string>) => {
    setErreur(null);
    setFait(null);
    setOccupe(true);
    try {
      setFait(await geste());
    } catch (e) {
      setErreur(e instanceof Error && e.name === "Error" ? e.message : "La copie n’a pas marché. Utilisez « Télécharger ».");
    } finally {
      setOccupe(false);
    }
  };

  const copierPhoto = () =>
    essayer(async () => {
      const png = fetch(adresse).then(async (r) => {
        if (!r.ok) throw new Error("Cette photo n’est plus lisible sur Temu.");
        return enPng(await r.blob(), MAX_IMAGE);
      });
      // La promesse est donnée telle quelle : Safari n'accepte la copie que dans le geste lui-même.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      return "Photo copiée. Collez-la dans Gemini.";
    });

  const ranger = (image: Blob | null | undefined) => {
    if (!image) return;
    void essayer(async () => {
      const r = await poster<{ refuse?: string }>("/api/recherche/gemini", {
        id: objet.id, source: objet.source, image: await enJpeg(image, MAX_IMAGE), vignette: objet.source ? await enJpeg(image, MAX_VIGNETTE) : undefined,
      });
      if (r.refuse) throw new Error(`Image écartée : ${r.refuse}. Votre photo n’a pas changé.`);
      router.refresh();
      return "Image rangée.";
    });
  };

  return (
    <div className="ds-main" onPaste={(e) => ranger([...e.clipboardData.files].find((f) => f.type.startsWith("image/")))}>
      <ol>
        <li>
          <Button disabled={occupe} onClick={() => void copierPhoto()}>
            Copier la photo
          </Button>
          <a href={adresse} download={`${objet.nom.slice(0, 40)}.jpg`} className="rv-lien">
            Télécharger
          </a>
        </li>
        <li>
          <Button
            disabled={occupe || !prompt.trim()}
            onClick={() =>
              void essayer(async () => {
                await navigator.clipboard.writeText(prompt);
                return "Prompt copié. Collez-le dans Gemini.";
              })
            }
          >
            Copier le prompt
          </Button>
          <a href="https://gemini.google.com/app" target="_blank" rel="noreferrer" className="rv-lien">
            Ouvrir Gemini
          </a>
        </li>
        <li>
          <input
            ref={choisir}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              ranger(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button variant="primary" disabled={occupe} onClick={() => choisir.current?.click()}>
            Ajouter l’image de Gemini
          </Button>
        </li>
      </ol>
      <p role="status" className="ds-note empty:hidden">
        {occupe ? "Un instant…" : fait}
      </p>
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
