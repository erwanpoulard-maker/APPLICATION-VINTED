"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { tentees } from "@/lib/photos/detourage/tentees";

type Photo = { displayPath: string; url: string };

/* Une seule file pour toute l'application : elle continue quand on change de page. */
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
    let premiere = true;
    while (file.length) {
      const p = file.shift()!;
      if (tentees.has(p.displayPath)) continue;
      tentees.add(p.displayPath);
      if (await detourerEtRanger(p)) faites++;
      // La première apparaît tout de suite ; ensuite par petits lots, pour ne pas faire sauter la page.
      if (faites && (premiere || faites >= 3 || !file.length)) {
        faites = 0;
        premiere = false;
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
