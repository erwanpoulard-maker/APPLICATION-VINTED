"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { askExtension } from "@/lib/extension/bridge";
import { useEnvoi, type Envoi } from "@/lib/sourcing/session";
import { plural } from "@/lib/text/plural";
import { noter, prendre } from "@/app/(app)/articles/mannequin/actions";
import { BesoinExtension } from "./besoin";
import { useExtension } from "./use-extension";

const CHAQUE_MS = 20_000;

/** Les photos mannequin demandées depuis le téléphone : sur le PC, Vendia les envoie à Gemini dès qu'il les voit. */
export function MannequinEnAttente() {
  const ext = useExtension();
  const { session, montree, vif, lancer } = useEnvoi();
  const [attente, setAttente] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const occupe = useRef(false);
  const pc = ext.kind !== "checking" && ext.kind !== "phone";
  const pret = ext.kind === "ok";

  useEffect(() => {
    if (!pc) return;
    const regarder = async () => {
      if (occupe.current) return;
      occupe.current = true;
      try {
        const { data } = await createClient().from("items").select("id").is("deleted_at", null).contains("mannequin", JSON.stringify([{ demande: true, pris: null, rate: false }])).limit(100);
        const n = data?.length ?? 0;
        setAttente(n);
        if (!n || !pret || vif) return;
        // Deux onglets Vendia ouverts : un seul s'en charge.
        await navigator.locks.request("vendia-mannequin", { ifAvailable: true }, async (verrou) => {
          if (!verrou) return;
          // Un envoi lancé depuis une autre page continue : on attend son tour.
          const etat = await askExtension<{ type: string; envoi?: Envoi | null }>({ type: "gemini-etat" }, ["gemini"], 2000);
          if (!etat || etat.envoi?.etat === "en_cours" || etat.envoi?.etat === "pause") return;
          const { objets, prompt } = await prendre();
          if (!objets.length) return;
          try {
            await lancer({ objets, prompt, page: "/articles/mannequin" });
            setErreur(null);
            setAttente(0);
          } catch (e) {
            await noter(objets.map((o) => o.id), "attente");
            setErreur(e instanceof Error ? e.message : "L’envoi à Gemini n’est pas parti.");
          }
        });
      } catch {
        // Réseau coupé : au prochain passage.
      } finally {
        occupe.current = false;
      }
    };
    void regarder();
    const horloge = setInterval(() => void regarder(), CHAQUE_MS);
    return () => clearInterval(horloge);
  }, [pc, pret, vif, lancer]);

  // Ce que Gemini n'a pas rendu est dit aussi sur le téléphone.
  const notee = useRef<string | null>(null);
  useEffect(() => {
    if (!montree || vif || session?.id !== montree.id || notee.current === montree.id) return;
    notee.current = montree.id;
    const rates = montree.objets.filter((o) => o.source === "mannequin" && o.etat !== "fait").map((o) => o.id);
    if (rates.length) void noter(rates, "rate");
  }, [montree, session, vif]);

  if (!attente || vif || (pret && !erreur)) return null;
  return (
    <div role="status" className="bg-jaune px-5 py-4 text-ink">
      <b>{plural(attente, "article(s)")} en attente de photos mannequin, depuis votre téléphone.</b>
      {erreur ? <p className="m-0">{erreur}</p> : null}
      <BesoinExtension ext={ext} geste="La création des photos" />
    </div>
  );
}
