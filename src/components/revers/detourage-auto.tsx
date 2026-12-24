"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

type Photo = { displayPath: string; url: string };

/*
 * Une seule file pour toute l'application : elle continue quand on change de page.
 * `tentees` évite d'insister en boucle sur une photo difficile.
 */
const tentees = new Set<string>();
let file: Photo[] = [];
let enCours = false;
let rafraichir: (() => void) | null = null;

async function vider() {
  if (enCours) return;
  enCours = true;
  try {
    const { detourerEtRanger, saitDetourer } = await import("@/lib/photos/detourage/detourer");
    if (!(await saitDetourer())) return;
    let faites = 0;
    while (file.length) {
      const p = file.shift()!;
      if (tentees.has(p.displayPath)) continue;
      tentees.add(p.displayPath);
      if (await detourerEtRanger(p)) faites++;
      // Un rafraîchissement par petit lot, pour ne pas faire sauter la page à chaque photo.
      if (faites && (faites >= 6 || !file.length)) {
        faites = 0;
        rafraichir?.();
      }
    }
  } finally {
    enCours = false;
  }
}

/**
 * Découpe en arrière-plan les vêtements qui ne le sont pas encore, un par un,
 * puis remet la page à jour. Invisible : la photo entière s'affiche en attendant.
 */
export function DetourageAuto({ photos }: { photos: (Photo | null)[] }) {
  const router = useRouter();
  useEffect(() => {
    rafraichir = () => router.refresh();
    return () => {
      rafraichir = null;
    };
  }, [router]);
  useEffect(() => {
    const todo = photos.filter((p): p is Photo => !!p && !tentees.has(p.displayPath));
    if (!todo.length) return;
    file = todo;
    const depart = setTimeout(() => void vider(), 1200);
    return () => clearTimeout(depart);
  }, [photos]);
  return null;
}
