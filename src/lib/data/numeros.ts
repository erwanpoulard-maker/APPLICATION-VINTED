import "server-only";

import { cache } from "react";
import { cleNumero, type Numerotable } from "@/lib/domain/numero";
import { etapeDe } from "@/lib/revers/etapes";
import { createClient } from "@/lib/supabase/server";

/** Les numéros tapés par la personne, pour tous les articles de la boutique ouverte. */
export interface Numeros {
  /** Faux tant que la base n'a pas la case « numero » (ajout-numero.sql) : tout le reste marche sans. */
  pret: boolean;
  /** Dans l'ordre de création, avec ou sans numéro : de quoi proposer le suivant. */
  articles: (Numerotable & { code: string; titre: string; vendu: boolean })[];
  par: Map<string, string>;
}

const PAGE = 1000;

/** Lu une seule fois par page, puis rapproché des articles par leur identifiant. */
export const lesNumeros = cache(async (): Promise<Numeros> => {
  const vide: Numeros = { pret: false, articles: [], par: new Map() };
  const supabase = await createClient();
  if (!supabase) return vide;
  const articles: Numeros["articles"] = [];
  for (let de = 0; ; de += PAGE) {
    const { data, error } = await supabase
      .from("items")
      .select("id, code, item_number, numero, title, status")
      .is("deleted_at", null)
      .order("item_number")
      .range(de, de + PAGE - 1);
    if (error) return vide;
    articles.push(...(data ?? []).map((r) => ({ id: r.id, code: r.code, n: r.item_number, numero: r.numero, titre: r.title?.trim() || "Sans titre", vendu: etapeDe(r.status) === "vendu" })));
    if ((data ?? []).length < PAGE) break;
  }
  return { pret: true, articles, par: new Map(articles.flatMap((a) => (a.numero ? [[a.id, a.numero] as const] : []))) };
});

/** L'autre article en stock qui porte déjà ce numéro, s'il y en a un. */
export function dejaPorte(numeros: Numeros, numero: string | null, saufId?: string) {
  if (!numero) return null;
  return numeros.articles.find((a) => a.id !== saufId && !a.vendu && a.numero && cleNumero(a.numero) === cleNumero(numero)) ?? null;
}
