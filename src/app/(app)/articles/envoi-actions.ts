"use server";

import { refresh } from "next/cache";
import { listItems } from "@/lib/data/queries";
import { plusProches, preparerEnvoi } from "@/lib/photos/envoi";
import { etiquette, pieceDe } from "@/lib/revers/piece";
import { createClient } from "@/lib/supabase/server";

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/** Un article où des photos peuvent aller. */
export interface Destinataire {
  id: string;
  code: string;
  numero: string | null;
  titre: string;
  etat: string;
  mini: string | null;
  /** Tout ce qui se cherche, en une ligne. */
  mots: string;
}

/** Les articles encore en stock, sauf celui d'où partent les photos ; les vêtements d'à côté d'abord. */
export async function articlesPourEnvoi(itemId: string): Promise<Destinataire[]> {
  const pieces = ((await listItems()) ?? []).map(pieceDe);
  const ici = pieces.find((p) => p.id === itemId)?.n ?? Infinity;
  return plusProches(
    pieces.filter((p) => p.id !== itemId && p.etape !== "vendu"),
    ici,
  ).map((p) => ({
    id: p.id,
    code: p.code,
    numero: p.numero,
    titre: p.titre,
    etat: etiquette(p),
    mini: p.mini,
    mots: [p.numero && `n° ${p.numero}`, p.titre, p.marque, p.taille, p.categorie].filter(Boolean).join(" "),
  }));
}

export interface EnvoiFait {
  error?: string;
  /** Les photos parties, et l'ordre d'avant dans l'article de départ : de quoi annuler. */
  parties?: string[];
  avant?: string[];
}

const RIEN = "Photos non envoyées : rien n’a bougé. Réessayez.";

/**
 * Envoie des photos d'un article vers un autre, à la suite des siennes. Les photos principales
 * des deux articles suivent. `place` sert à annuler : chaque photo retrouve son rang.
 */
export async function envoyerPhotos(de: string, vers: string, photos: string[], place?: string[]): Promise<EnvoiFait> {
  const supabase = await createClient();
  if (!supabase || de === vers) return { error: RIEN };
  const [article, lignes] = await Promise.all([
    supabase.from("items").select("id").eq("id", vers).is("deleted_at", null).maybeSingle(),
    supabase.from("photos").select("id, item_id").in("item_id", [de, vers]).neq("state", "corbeille").order("sort_order"),
  ]);
  if (article.error || lignes.error) return { error: RIEN };
  if (!article.data) return { error: "Cet article n’existe plus : rien n’a bougé." };
  const dans = (id: string) => lignes.data.filter((p) => p.item_id === id).map((p) => p.id);
  const avant = dans(de);
  const { partent, restent, arrivee } = preparerEnvoi({ depart: avant, cible: dans(vers), photos, place });
  if (!partent.length) return { error: "Ces photos ne sont plus dans cet article. Rechargez la page." };

  // D'un seul coup, toutes ou aucune. Sans rang, elles se lisent déjà à la fin de l'article d'arrivée.
  const envoi = await supabase.from("photos").update({ item_id: vers, sort_order: null }).in("id", partent).eq("item_id", de).select("id");
  if (envoi.error || !envoi.data.length) return { error: RIEN };
  const rangees = await Promise.all([ranger(supabase, vers, arrivee), ranger(supabase, de, restent)]);
  refresh();
  return rangees.every(Boolean) ? { parties: partent, avant } : { error: "Photos envoyées, mais leur ordre n’est pas enregistré. Rechargez la page." };
}

/** Range les photos d'un article dans cet ordre ; la première devient la principale. */
async function ranger(supabase: Client, itemId: string, ids: string[]): Promise<boolean> {
  const r = await Promise.all([
    supabase.from("items").update({ main_photo_id: ids[0] ?? null }).eq("id", itemId),
    ...ids.map((id, i) => supabase.from("photos").update({ sort_order: i }).eq("id", id).eq("item_id", itemId)),
  ]);
  return r.every((x) => !x.error);
}
