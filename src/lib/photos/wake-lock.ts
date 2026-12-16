"use client";

import { useEffect } from "react";

/**
 * Garde l'écran allumé tant que `active` est vrai (préparation ou envoi des
 * photos). Sur iPhone, un écran qui se verrouille met la page en pause et
 * coupe l'envoi. Navigateur trop ancien : rien ne se passe, sans erreur.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const take = () => {
      if (stopped || document.visibilityState !== "visible") return;
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          if (stopped) void l.release();
          else lock = l;
        })
        .catch(() => undefined);
    };
    take();
    // Le verrou saute quand on change d'appli : on le reprend au retour.
    document.addEventListener("visibilitychange", take);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", take);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}
