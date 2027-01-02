"use client";

import { useCallback, useEffect, useState } from "react";
import { askExtension } from "@/lib/extension/bridge";

/** Un appel à Vendia. L'erreur est déjà une phrase à montrer. */
export async function poster<T>(url: string, corps: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as (T & { error?: string }) | null | undefined;
  if (!res?.ok || !json || json.error) throw new Error(json?.error ?? "Vendia ne répond pas, réessayez.");
  return json;
}

/** Une recherche Temu ou un envoi à Gemini, mené par l'extension dans un onglet ouvert devant vous. */
interface Session {
  id: string;
  etat: "en_cours" | "pause" | "finie" | "arretee";
  raison: string;
  i: number;
  at: number;
}
export interface Chasse extends Session {
  total: number;
  recherches: { mots: string; nom: string; trouves: number | null }[];
}
export interface Envoi extends Session {
  objets: { id: string; nom: string; source?: string; etat: "attente" | "fait" | "sans_image" | "refusee"; raison?: string }[];
}

const REFUS: Record<string, string> = {
  origine: "Ouvrez Vendia à son adresse habituelle, puis recommencez.",
  vide: "Il n’y a rien à envoyer.",
};

function useSession<S extends Session>(type: "chasse" | "gemini", champ: "chasse" | "envoi") {
  const [session, setSession] = useState<S | null>(null);
  /** La dernière qu'on a vue tourner ici : son résultat reste affiché. Une ancienne, déjà finie, ne revient pas. */
  const [suivie, setSuivie] = useState<string | null>(null);
  const demander = useCallback(
    async (geste: "start" | "stop" | "etat", corps: object = {}) => {
      const r = await askExtension<{ type: string; error?: string | null; chasse?: S | null; envoi?: S | null }>({ type: `${type}-${geste}`, ...corps }, [type], geste === "etat" ? 2000 : 6000);
      if (r && !r.error) {
        const s = r[champ] ?? null;
        setSession(s);
        if (s && (s.etat === "en_cours" || s.etat === "pause")) setSuivie(s.id);
      }
      return r;
    },
    [type, champ],
  );
  const vif = session?.etat === "en_cours" || session?.etat === "pause";
  useEffect(() => {
    const relire = () => document.visibilityState === "visible" && void demander("etat");
    relire();
    document.addEventListener("visibilitychange", relire);
    const horloge = vif ? setInterval(() => void demander("etat"), 1500) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", relire);
      clearInterval(horloge);
    };
  }, [demander, vif]);
  const lancer = useCallback(
    async (corps: object) => {
      const r = await demander("start", corps);
      if (!r) throw new Error("L’extension ne répond pas. Rechargez cette page, puis recommencez.");
      if (r.error) throw new Error(REFUS[r.error] ?? `L’extension a refusé : ${r.error}`);
    },
    [demander],
  );
  return { session, montree: session && session.id === suivie ? session : null, vif, lancer, arreter: () => void demander("stop") };
}

export const useChasse = () => useSession<Chasse>("chasse", "chasse");
export const useEnvoi = () => useSession<Envoi>("gemini", "envoi");
