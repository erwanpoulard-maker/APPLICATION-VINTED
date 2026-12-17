"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Montre l'entrée immersive une seule fois, et seulement en arrivant sur l'accueil : jamais sur une page de travail. */
export function IntroOnce() {
  const path = usePathname();
  useEffect(() => {
    if (path !== "/") return;
    try {
      if (localStorage.getItem("pli-intro-vue")) return;
      localStorage.setItem("pli-intro-vue", "1");
    } catch {
      return;
    }
    window.location.replace("/bienvenue#revoir");
  }, [path]);
  return null;
}
