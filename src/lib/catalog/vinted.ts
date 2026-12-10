/**
 * Catalogue façon Vinted : logique de recherche dans l'arbre, tailles et mesures.
 *
 * Les DONNÉES sont dans src/lib/catalog/data/ :
 * - categories.ts : l'arbre des catégories (et les anciennes clés) ;
 * - sizes.ts : les systèmes de tailles ;
 * - colors.ts : les couleurs.
 * Les compléter ne demande aucune modification ici ni dans la base.
 *
 * En base, une catégorie n'est créée (table categories, propre au compte)
 * que lorsqu'un article l'utilise : clé = `key` du catalogue.
 */

import { CATALOG, LEGACY_KEYS, slug, type CatalogNode, type MeasureKey } from "./data/categories";
import { JEANS_W_FR, SIZE_SYSTEMS, sizeDisplay, type SizeSystem } from "./data/sizes";

export { CATALOG, slug, SIZE_SYSTEMS, sizeDisplay };
export type { CatalogNode, MeasureKey, SizeSystem };

export const MEASURE_LABELS: Record<MeasureKey, string> = {
  aisselle_aisselle: "Aisselle à aisselle",
  longueur: "Longueur",
  manche: "Manche",
  epaules: "Épaules",
  tour_taille: "Tour de taille",
  hanches: "Hanches",
  entrejambe: "Entrejambe",
  cuisse: "Cuisse",
  bas_jambe: "Bas de jambe",
  longueur_semelle: "Longueur intérieure",
  largeur: "Largeur",
  hauteur: "Hauteur",
  profondeur: "Profondeur",
};

/** Comment prendre chaque mesure, en une ligne (vêtement posé à plat). */
export const MEASURE_HELP: Record<MeasureKey, string> = {
  aisselle_aisselle: "D’une aisselle à l’autre, juste sous les manches",
  longueur: "Du haut (col ou ceinture) jusqu’en bas",
  manche: "De la couture de l’épaule au bout de la manche",
  epaules: "D’une couture d’épaule à l’autre",
  tour_taille: "La ceinture d’un bord à l’autre, à plat",
  hanches: "D’un côté à l’autre, au plus large des hanches",
  entrejambe: "De l’entrejambe jusqu’en bas de la jambe",
  cuisse: "En haut de la jambe, d’un bord à l’autre",
  bas_jambe: "L’ouverture en bas de la jambe, à plat",
  longueur_semelle: "Intérieur de la chaussure, talon → bout",
  largeur: "D’un côté à l’autre",
  hauteur: "Du bas jusqu’en haut (sans la anse)",
  profondeur: "De l’avant à l’arrière",
};

// ---------- Recherche dans l'arbre ----------

export interface ResolvedCategory {
  key: string;
  /** Chemin lisible : « Femmes > Vêtements > Maillots de bain > Une pièce ». */
  path: string;
  labels: string[];
  sizes: SizeSystem | null;
  measures: MeasureKey[];
  isLeaf: boolean;
}

const INDEX = new Map<string, ResolvedCategory>();
const NODES = new Map<string, CatalogNode>();
(function walk(nodes: CatalogNode[], parents: string[], sizes: SizeSystem | null, measures: MeasureKey[]) {
  for (const n of nodes) {
    const s = n.sizes ?? sizes;
    const m = n.measures ?? measures;
    const labels = [...parents, n.label];
    INDEX.set(n.key, { key: n.key, path: labels.join(" > "), labels, sizes: s, measures: m, isLeaf: !n.children?.length });
    NODES.set(n.key, n);
    if (n.children) walk(n.children, labels, s, m);
  }
})(CATALOG, [], null, []);

/** Clé actuelle d'une catégorie (les anciennes clés sont redirigées). */
export function currentKey(key: string | null | undefined): string | null {
  if (!key) return null;
  if (INDEX.has(key)) return key;
  const next = LEGACY_KEYS[key];
  return next && INDEX.has(next) ? next : null;
}

export function resolveCategory(key: string | null | undefined): ResolvedCategory | null {
  const k = currentKey(key);
  return k ? (INDEX.get(k) ?? null) : null;
}

export function childrenOf(key: string | null): CatalogNode[] {
  if (!key) return CATALOG;
  return NODES.get(currentKey(key) ?? "")?.children ?? [];
}

/** Toutes les catégories du catalogue (pour la recherche rapide). */
export function allCategories(): ResolvedCategory[] {
  return [...INDEX.values()];
}

/** Chaîne des clés du rayon jusqu'à la catégorie (f → f.vet → f.vet.hauts → …). */
export function chainOf(key: string | null | undefined): string[] {
  const k = currentKey(key);
  if (!k) return [];
  const parts = k.split(".");
  return parts.map((_, i) => parts.slice(0, i + 1).join(".")).filter((x) => INDEX.has(x));
}

export function sizesFor(key: string | null | undefined): string[] {
  const c = resolveCategory(key);
  return c?.sizes ? SIZE_SYSTEMS[c.sizes].sizes : [];
}

/** Lit un W (et un L) écrit : « W32 », « W32/L34 », « W32 L34 », « 32/34 », « W32 - 42FR ». */
export function parseJeanWritten(written: string): { w: number; l: number | null } | null {
  const m = /^\s*W?\s*(\d{2})\s*(?:[/ ]\s*L?\s*(\d{2}))?\s*(?:[-|].*)?$/i.exec(written.replace(/\bL(?=\d)/i, " L"));
  return m ? { w: Number(m[1]), l: m[2] ? Number(m[2]) : null } : null;
}

/** Valeur d'une taille de jean : « W32 - 42FR », « W32/L34 - 42FR » (FR d'après Vinted). */
export function jeanSizeValue(w: number, l: number | null): string {
  const fr = JEANS_W_FR.find((r) => r.w === w)?.fr;
  const base = l ? `W${w}/L${l}` : `W${w}`;
  return fr ? `${base} - ${fr}FR` : base;
}

/**
 * Retrouve l'option de taille correspondant à ce qui est écrit sur l'étiquette :
 * « M » → « M / 38 / 10 », « 38 » → « M / 38 / 10 », « 32 » (jean) → « W32 - 42FR ».
 */
export function matchSize(key: string | null | undefined, written: string | null | undefined): string | null {
  if (!written) return null;
  const c = resolveCategory(key);
  const options = sizesFor(key);
  const w = written.trim().toUpperCase().replace(/\s+/g, "");
  if (!options.length) return written.trim();
  for (const o of options) {
    const parts = o.toUpperCase().split("/").map((p) => p.trim().replace(/\s+/g, ""));
    if (parts.includes(w) || o.toUpperCase().replace(/\s+/g, "") === w) return o;
  }
  // Jeans : « 32 » → W32 - 42FR ; « W32 L34 », « 32/34 » → W32/L34 - 42FR (le L de l'étiquette est gardé).
  if (c?.sizes === "jeans") {
    const j = parseJeanWritten(written);
    if (j && JEANS_W_FR.some((r) => r.w === j.w)) return jeanSizeValue(j.w, j.l);
  }
  // Lettres homme écrites « 2XL » / « 3XL ».
  const xl = /^([23])XL$/.exec(w);
  if (xl) {
    const hit = options.find((o) => o.toUpperCase().startsWith("X".repeat(Number(xl[1])) + "L"));
    if (hit) return hit;
  }
  // Enfants : « 8 ANS », « 8A », « 128 » → « 8 ans / 128 cm ».
  const age = /^(\d{1,2})(?:ANS?|A|Y|YEARS?)$/.exec(w);
  if (age) {
    const hit = options.find((o) => o.startsWith(`${age[1]} ans`));
    if (hit) return hit;
  }
  const months = /^(\d{1,2})(?:MOIS|M)$/.exec(w);
  if (months) {
    const hit = options.find((o) => o.startsWith(`${months[1]} mois`));
    if (hit) return hit;
  }
  const cm = /^(\d{2,3})(?:CM)?$/.exec(w);
  if (cm) {
    const hit = options.find((o) => o.endsWith(`/ ${cm[1]} cm`));
    if (hit) return hit;
  }
  return written.trim();
}

/** Catégorie probable d'après la reconnaissance visuelle (type + rayon). */
export function guessCategory(type: string | null | undefined, audience: "femme" | "homme" | "enfant" | "mixte" | null | undefined): string | null {
  if (!type) return null;
  const t = slug(type).replace(/_/g, " ");
  const side = audience === "homme" ? "h" : audience === "enfant" ? "e" : "f";
  const rules: [RegExp, string, string, string][] = [
    // [motif, femme, homme, enfant]
    [/bikini|tankini|deux pieces/, "f.vet.maillots.bikinis_et_tankinis", "h.vet.maillots", "e.filles.maillots_de_bain"],
    [/maillot de bain|une piece|maillot une/, "f.vet.maillots.une_piece", "h.vet.maillots", "e.filles.maillots_de_bain"],
    [/short de bain|boxer de bain|slip de bain/, "f.vet.maillots.autres_maillots_de_bain", "h.vet.maillots", "e.garcons.maillots_de_bain"],
    [/soutien gorge/, "f.vet.lingerie.soutiens_gorge", "h.vet.sous_vetements.sous_vetements", "e.filles.autres"],
    [/chaussette/, "f.vet.lingerie.chaussettes", "h.vet.sous_vetements.chaussettes", "e.filles.autres"],
    [/pyjama/, "f.vet.lingerie.pyjamas", "h.vet.pyjamas.ensembles_pyjama", "e.filles.pyjamas"],
    [/basket|sneaker/, "f.chaussures.baskets", "h.chaussures.baskets", "e.filles.chaussures"],
    [/bottine/, "f.chaussures.bottes.bottines", "h.chaussures.bottes.bottines_a_lacets", "e.filles.chaussures"],
    [/botte/, "f.chaussures.bottes.autres_bottes", "h.chaussures.bottes.autres_bottes", "e.filles.chaussures"],
    [/sandale/, "f.chaussures.sandales", "h.chaussures.sandales", "e.filles.chaussures"],
    [/escarpin/, "f.chaussures.escarpins", "h.chaussures.chaussures_habillees", "e.filles.chaussures"],
    [/mocassin|bateau/, "f.chaussures.mocassins_et_chaussures_bateau", "h.chaussures.mocassins", "e.filles.chaussures"],
    [/tong|claquette/, "f.chaussures.claquettes_et_tongs", "h.chaussures.tongs", "e.filles.chaussures"],
    [/chaussure|derby|richelieu/, "f.chaussures.autres_chaussures", "h.chaussures.autres_chaussures", "e.filles.chaussures"],
    [/doudoune/, "f.vet.manteaux.vestes.doudounes", "h.vet.manteaux.vestes.doudounes", "e.filles.manteaux_et_vestes"],
    [/parka/, "f.vet.manteaux.manteaux.parkas", "h.vet.manteaux.manteaux.parkas", "e.filles.manteaux_et_vestes"],
    [/veste en jean/, "f.vet.manteaux.vestes.vestes_en_jean", "h.vet.manteaux.vestes.vestes_en_jean", "e.filles.manteaux_et_vestes"],
    [/polaire/, "f.vet.manteaux.vestes.vestes_polaires", "h.vet.manteaux.vestes.vestes_polaires", "e.filles.manteaux_et_vestes"],
    [/cuir|perfecto/, "f.vet.manteaux.vestes.vestes_en_cuir", "h.vet.manteaux.vestes.vestes_en_cuir", "e.filles.manteaux_et_vestes"],
    [/sans manche/, "f.vet.manteaux.gilets_sans_manches", "h.vet.manteaux.gilets_sans_manches", "e.filles.manteaux_et_vestes"],
    [/blazer/, "f.vet.blazers.blazers", "h.vet.costumes.blazers", "e.filles.manteaux_et_vestes"],
    [/costume/, "f.vet.blazers.autres_ensembles", "h.vet.costumes.costumes", "e.garcons.ensembles"],
    [/trench/, "f.vet.manteaux.manteaux.trenchs", "h.vet.manteaux.manteaux.trenchs", "e.filles.manteaux_et_vestes"],
    [/manteau|caban/, "f.vet.manteaux.manteaux.autres_manteaux", "h.vet.manteaux.manteaux.autres_manteaux", "e.filles.manteaux_et_vestes"],
    [/coupe vent|k way/, "f.vet.manteaux.vestes.vestes_coupe_vent", "h.vet.manteaux.vestes.vestes_coupe_vent", "e.filles.manteaux_et_vestes"],
    [/blouson|veste/, "f.vet.manteaux.vestes.autres_vestes", "h.vet.manteaux.vestes.autres_vestes", "e.filles.manteaux_et_vestes"],
    [/robe/, "f.vet.robes.autres_robes", "f.vet.robes.autres_robes", "e.filles.robes"],
    [/jupe/, "f.vet.jupes.autres_jupes", "f.vet.jupes.autres_jupes", "e.filles.jupes"],
    [/combishort/, "f.vet.combinaisons.combishorts", "h.vet.autres", "e.filles.ensembles"],
    [/combinaison|salopette/, "f.vet.combinaisons.combinaisons", "h.vet.autres", "e.filles.ensembles"],
    [/survetement/, "f.vet.sport.survetements", "h.vet.sport.survetements", "e.filles.vetements_de_sport"],
    [/maillot de foot|maillot de football/, "f.vet.sport.hauts_et_t_shirts_de_sport", "h.vet.sport.maillots_de_football", "e.garcons.vetements_de_sport"],
    [/legging/, "f.vet.pantalons.leggings", "h.vet.pantalons.autres_pantalons", "e.filles.pantalons_et_jeans"],
    [/jogging/, "f.vet.pantalons.joggings", "h.vet.pantalons.joggings", "e.filles.pantalons_et_jeans"],
    [/bermuda/, "f.vet.shorts.bermudas", "h.vet.shorts.autres_shorts", "e.filles.shorts"],
    [/short en jean/, "f.vet.shorts.shorts_en_jean", "h.vet.shorts.shorts_en_jean", "e.filles.shorts"],
    [/short/, "f.vet.shorts.autres_shorts", "h.vet.shorts.autres_shorts", "e.filles.shorts"],
    [/jean.*skinny|skinny.*jean/, "f.vet.jeans.jeans_skinny", "h.vet.jeans.jeans_skinny", "e.filles.pantalons_et_jeans"],
    [/jean.*slim|slim.*jean/, "f.vet.jeans.jeans_slim", "h.vet.jeans.jeans_slim", "e.filles.pantalons_et_jeans"],
    [/jean.*(droit|straight|501)/, "f.vet.jeans.jeans_droits", "h.vet.jeans.jeans_coupe_droite", "e.filles.pantalons_et_jeans"],
    [/jean/, "f.vet.jeans.autres_jeans", "h.vet.jeans", "e.filles.pantalons_et_jeans"],
    [/chino/, "f.vet.pantalons.pantalons_chino", "h.vet.pantalons.chinos", "e.filles.pantalons_et_jeans"],
    [/cargo/, "f.vet.pantalons.autres_pantalons", "h.vet.pantalons.pantalons_cargo", "e.filles.pantalons_et_jeans"],
    [/pantalon/, "f.vet.pantalons.autres_pantalons", "h.vet.pantalons.autres_pantalons", "e.filles.pantalons_et_jeans"],
    [/capuche|hoodie/, "f.vet.sweats.sweats_a_capuche", "h.vet.sweats.pulls_et_pulls_a_capuche", "e.filles.sweats_et_pulls"],
    [/sweat/, "f.vet.sweats.sweats", "h.vet.sweats.sweats", "e.filles.sweats_et_pulls"],
    [/col roule/, "f.vet.sweats.pulls_col_roule", "h.vet.sweats.pulls_et_pulls_a_capuche", "e.filles.sweats_et_pulls"],
    [/cardigan|gilet/, "f.vet.sweats.cardigans", "h.vet.sweats.cardigans", "e.filles.sweats_et_pulls"],
    [/pull/, "f.vet.sweats.pulls", "h.vet.sweats.pulls_et_pulls_a_capuche", "e.filles.sweats_et_pulls"],
    [/chemise/, "f.vet.hauts.chemises", "h.vet.hauts.chemises", "e.garcons.chemises"],
    [/blouse/, "f.vet.hauts.blouses", "h.vet.hauts.chemises", "e.filles.hauts_et_t_shirts"],
    [/polo/, "f.vet.hauts.polos", "h.vet.hauts.polos", "e.filles.hauts_et_t_shirts"],
    [/debardeur|sans manches/, "f.vet.hauts.debardeurs", "h.vet.hauts.debardeurs", "e.filles.hauts_et_t_shirts"],
    [/crop|top court/, "f.vet.hauts.tops_courts", "h.vet.hauts.t_shirts", "e.filles.hauts_et_t_shirts"],
    [/body/, "f.vet.hauts.bodies", "h.vet.hauts.t_shirts", "e.filles.hauts_et_t_shirts"],
    [/t shirt|tee shirt|tshirt|^tee/, "f.vet.hauts.t_shirts", "h.vet.hauts.t_shirts", "e.filles.hauts_et_t_shirts"],
    [/top|haut/, "f.vet.hauts.autres_hauts", "h.vet.hauts.t_shirts", "e.filles.hauts_et_t_shirts"],
    [/sac a dos/, "f.sacs.sacs_a_dos", "h.sacs.sacs_a_dos", "e.filles.accessoires"],
    [/banane/, "f.sacs.sacs_banane", "h.sacs.sacs_banane", "e.filles.accessoires"],
    [/sacoche|besace/, "f.sacs.sacs_bandouliere", "h.sacs.sacoches_et_besaces", "e.filles.accessoires"],
    [/portefeuille/, "f.sacs.portefeuilles", "h.sacs.portefeuilles", "e.filles.accessoires"],
    [/sac/, "f.sacs.autres_sacs", "h.sacs.autres_sacs", "e.filles.accessoires"],
    [/ceinture/, "f.accessoires.ceintures", "h.accessoires.ceintures", "e.filles.accessoires"],
    [/casquette/, "f.accessoires.chapeaux_et_casquettes", "h.chapeaux.casquettes", "e.filles.accessoires"],
    [/bonnet/, "f.accessoires.chapeaux_et_casquettes", "h.chapeaux.bonnets", "e.filles.accessoires"],
    [/bob/, "f.accessoires.chapeaux_et_casquettes", "h.chapeaux.bobs", "e.filles.accessoires"],
    [/chapeau/, "f.accessoires.chapeaux_et_casquettes", "h.chapeaux.chapeaux", "e.filles.accessoires"],
    [/echarpe|foulard/, "f.accessoires.echarpes_et_foulards", "h.accessoires.echarpes", "e.filles.accessoires"],
    [/cravate|noeud papillon/, "f.accessoires.autres_accessoires", "h.accessoires.cravates_et_noeuds_papillon", "e.garcons.accessoires"],
  ];
  for (const [re, f, h, e] of rules) {
    if (!re.test(t)) continue;
    const key = side === "h" ? h : side === "f" ? f : e;
    return INDEX.has(key) ? key : null;
  }
  return null;
}
