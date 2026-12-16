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

/**
 * Clé actuelle d'une catégorie. Les anciennes clés sont redirigées ; une
 * sous-catégorie qui n'existe plus remonte à sa catégorie parente
 * (« h.vet.pantalons.chinos » → « h.vet.pantalons »), jamais plus haut que la
 * famille (« h.vet »).
 */
export function currentKey(key: string | null | undefined): string | null {
  if (!key) return null;
  if (INDEX.has(key)) return key;
  const next = LEGACY_KEYS[key];
  if (next && INDEX.has(next)) return next;
  const parts = key.split(".");
  for (let n = parts.length - 1; n >= 2; n--) {
    const parent = parts.slice(0, n).join(".");
    if (INDEX.has(parent)) return parent;
  }
  return null;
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

/**
 * Comme guessCategory, mais le titre peut préciser le type (« Pull » + « Pull col V … » → Pulls col V).
 * Le titre ne fait que descendre dans la même famille : il ne change jamais de rayon ni de famille.
 */
export function guessCategoryWithTitle(type: string | null | undefined, title: string | null | undefined, audience: Parameters<typeof guessCategory>[1]): string | null {
  const base = guessCategory(type, audience);
  if (!title) return base;
  const refined = guessCategory(`${type ?? ""} ${title}`, audience);
  if (!base) return refined;
  const family = (k: string) => k.split(".").slice(0, 3).join(".");
  return refined && family(refined) === family(base) ? refined : base;
}

/** Catégorie probable d'après la reconnaissance visuelle (type + rayon). */
export function guessCategory(type: string | null | undefined, audience: "femme" | "homme" | "enfant" | "mixte" | null | undefined): string | null {
  if (!type) return null;
  const t = slug(type).replace(/_/g, " ");
  const side = audience === "homme" ? "h" : audience === "enfant" ? "e" : "f";
  // Clés visées au plus précis : une sous-catégorie pas encore capturée remonte seule à sa parente.
  const rules: [RegExp, string, string, string][] = [
    // [motif, femme, homme, enfant]
    [/bikini|tankini|deux pieces/, "f.vet.maillots.deux_pieces", "h.vet.maillots", "e.filles.equipements_de_natation.maillot_de_bain_2_pieces"],
    [/maillot de bain|une piece|maillot une/, "f.vet.maillots.une_piece", "h.vet.maillots", "e.filles.equipements_de_natation.maillot_de_bain_1_piece"],
    [/short de bain|boxer de bain|slip de bain/, "f.vet.maillots.autres", "h.vet.maillots", "e.garcons.equipements_de_natation.maillots_de_bain"],
    [/pareo|sarong/, "f.vet.maillots.pareos_et_sarongs", "h.vet.maillots", "e.filles.equipements_de_natation"],
    [/soutien gorge/, "f.vet.lingerie.soutiens_gorge", "h.vet.sous_vetements", "e.filles.sous_vetements.autre"],
    [/chaussette/, "f.vet.lingerie.chaussettes", "h.vet.sous_vetements.chaussettes", "e.filles.sous_vetements.chaussettes"],
    [/collant/, "f.vet.lingerie.collants", "h.vet.sous_vetements", "e.filles.sous_vetements.collants"],
    [/pyjama|nuisette/, "f.vet.lingerie.pyjamas_et_tenues_de_nuit", "h.vet.pyjamas.ensembles_de_pyjamas", "e.filles.pyjamas_et_chemises_de_nuit"],
    [/basket|sneaker/, "f.chaussures.baskets", "h.chaussures.baskets", "e.filles.chaussures.baskets"],
    [/botte|bottine/, "f.chaussures.bottes", "h.chaussures.bottes", "e.filles.chaussures.bottes"],
    [/sandale/, "f.chaussures.sandales", "h.chaussures.sandales", "e.filles.chaussures.sandales_claquettes_et_tongs.sandales"],
    [/mocassin|bateau/, "f.chaussures.mocassins_et_chaussures_bateau", "h.chaussures.mocassins", "e.garcons.chaussures.mocassins_et_chaussures_bateau"],
    [/tong|claquette/, "f.chaussures.claquettes_et_tongs", "h.chaussures.tongs", "e.filles.chaussures.sandales_claquettes_et_tongs"],
    [/chausson|pantoufle/, "f.chaussures.chaussons_et_pantoufles", "h.chaussures.chaussons_et_pantoufles", "e.filles.chaussures.chaussons_et_pantoufles"],
    [/chaussure|derby|richelieu|escarpin/, "f.chaussures", "h.chaussures.chaussures_habillees", "e.filles.chaussures"],
    [/sans manche/, "f.vet.manteaux.gilets_sans_manches", "h.vet.manteaux.gilets_sans_manches", "e.filles.vetements_d_exterieur.vestes_sans_manches"],
    [/poncho|cape/, "f.vet.manteaux.capes_et_ponchos", "h.vet.manteaux.ponchos", "e.filles.vetements_d_exterieur.vetements_de_pluie.ponchos"],
    [/blazer/, "f.vet.blazers.blazers", "h.vet.costumes.blazers", "e.filles.vetements_d_exterieur.vestes.blazers"],
    [/tailleur/, "f.vet.blazers.autres_ensembles_tailleurs", "h.vet.costumes.costumes", "e.filles.tenues_de_soiree"],
    [/costume/, "f.vet.blazers.autres_ensembles_tailleurs", "h.vet.costumes.costumes", "e.garcons.tenues_de_soiree"],
    [/manteau|parka|trench|caban|duffle/, "f.vet.manteaux.manteaux", "h.vet.manteaux.manteaux", "e.filles.vetements_d_exterieur.manteaux"],
    [/kimono/, "f.vet.sweats.kimonos", "h.vet.manteaux.vestes", "e.filles.autres"],
    [/bolero/, "f.vet.sweats.boleros", "h.vet.sweats.autres", "e.filles.pulls_sweats.boleros"],
    [/doudoune|blouson|veste|coupe vent|k way|perfecto/, "f.vet.manteaux.vestes", "h.vet.manteaux.vestes", "e.filles.vetements_d_exterieur.vestes"],
    [/robe/, "f.vet.robes.autres_robes", "f.vet.robes.autres_robes", "e.filles.robes"],
    [/jupe/, "f.vet.jupes", "f.vet.jupes", "e.filles.jupes"],
    [/combishort|combi short/, "f.vet.combinaisons.combi_shorts", "h.vet.autres", "e.filles.autres"],
    [/combinaison/, "f.vet.combinaisons.combinaisons", "h.vet.autres", "e.filles.autres"],
    [/salopette/, "f.vet.combinaisons.autres_combinaisons_combishorts", "h.vet.autres", "e.filles.pantalons_et_shorts.salopettes"],
    [/survetement/, "f.vet.sport.survetements", "h.vet.sport.survetements", "e.filles.vetements_de_sport"],
    [/brassiere/, "f.vet.sport.brassieres", "h.vet.sport", "e.filles.vetements_de_sport"],
    [/maillot de foot|maillot de football/, "f.vet.sport.maillots", "h.vet.sport", "e.garcons.vetements_de_sport"],
    [/legging/, "f.vet.pantalons.leggings", "h.vet.pantalons", "e.filles.pantalons_et_shorts.leggings"],
    [/sarouel/, "f.vet.pantalons.sarouels", "h.vet.pantalons", "e.filles.pantalons_et_shorts.sarouels"],
    [/jogging/, "f.vet.pantalons.autres_pantalons", "h.vet.pantalons.jogging", "e.filles.pantalons_et_shorts.autres"],
    [/short en jean/, "f.vet.shorts.short_en_jean", "h.vet.shorts.shorts_en_jean", "e.filles.pantalons_et_shorts.shorts_et_pantacourts"],
    [/short cargo/, "f.vet.shorts.shorts_cargo", "h.vet.shorts.shorts_cargo", "e.filles.pantalons_et_shorts.shorts_et_pantacourts"],
    [/short|bermuda/, "f.vet.shorts.autres_shorts", "h.vet.shorts.autres_shorts", "e.filles.pantalons_et_shorts.shorts_et_pantacourts"],
    [/jean.*skinny|skinny.*jean/, "f.vet.jeans.jeans_skinny", "h.vet.jeans.jeans_skinny", "e.filles.pantalons_et_shorts.jeans_slim"],
    [/jean.*slim|slim.*jean/, "f.vet.jeans.autre", "h.vet.jeans.jeans_slim", "e.filles.pantalons_et_shorts.jeans_slim"],
    [/jean.*(boyfriend)/, "f.vet.jeans.jeans_boyfriend", "h.vet.jeans", "e.filles.pantalons_et_shorts.jeans"],
    [/jean.*(evase|flare|patte)/, "f.vet.jeans.jeans_evases", "h.vet.jeans", "e.filles.pantalons_et_shorts.pantalons_pattes_d_elephant"],
    [/jean.*taille haute|jean.*mom/, "f.vet.jeans.jeans_taille_haute", "h.vet.jeans", "e.filles.pantalons_et_shorts.jeans"],
    [/jean.*(droit|straight|501)/, "f.vet.jeans.jeans_droits", "h.vet.jeans.jeans_coupe_droite", "e.filles.pantalons_et_shorts.jeans"],
    [/jean/, "f.vet.jeans.autre", "h.vet.jeans", "e.filles.pantalons_et_shorts.jeans"],
    [/chino|pantacourt/, "f.vet.pantalons.pantalons_courts_chinos", "h.vet.pantalons.chinos", "e.filles.pantalons_et_shorts.autres"],
    [/pantalon.*(large|palazzo)/, "f.vet.pantalons.pantalons_a_jambes_larges", "h.vet.pantalons.pantalons_a_jambes_larges", "e.filles.pantalons_et_shorts.pantalons_pattes_d_elephant"],
    [/pantalon.*droit/, "f.vet.pantalons.pantalons_droits", "h.vet.pantalons", "e.filles.pantalons_et_shorts.autres"],
    [/pantalon/, "f.vet.pantalons.autres_pantalons", "h.vet.pantalons.autres_pantalons", "e.filles.pantalons_et_shorts.autres"],
    [/capuche|hoodie/, "f.vet.sweats.sweats_a_capuche", "h.vet.sweats.pulls_et_pulls_a_capuche", "e.filles.pulls_sweats.pulls_a_capuche_sweatshirts"],
    [/col v/, "f.vet.sweats.sweats.pulls_col_v", "h.vet.sweats.pulls_et_pulls_a_capuche", "e.filles.pulls_sweats.pulls_col_v"],
    [/col roule/, "f.vet.sweats.sweats.pulls_col_roule", "h.vet.sweats.pulls_et_pulls_a_capuche", "e.filles.pulls_sweats.pulls_a_col_roule"],
    [/sweat/, "f.vet.sweats.sweats_a_capuche", "h.vet.sweats.sweats", "e.filles.pulls_sweats.pulls_a_capuche_sweatshirts"],
    [/cardigan|gilet/, "f.vet.sweats.cardigans", "h.vet.sweats.cardigans", "e.filles.pulls_sweats.gilets"],
    [/pull/, "f.vet.sweats.sweats.autres_sweats", "h.vet.sweats.pulls_et_pulls_a_capuche", "e.filles.pulls_sweats.pulls"],
    [/chemise/, "f.vet.hauts.chemises", "h.vet.hauts.chemises", "e.garcons.chemises_et_t_shirts.chemises"],
    [/blouse/, "f.vet.hauts.blouses", "h.vet.hauts.chemises", "e.filles.chemises_et_t_shirts.chemises"],
    [/tunique/, "f.vet.hauts.tuniques", "h.vet.hauts.t_shirts", "e.filles.chemises_et_t_shirts.tuniques"],
    [/polo/, "f.vet.hauts.autres_hauts", "h.vet.hauts.polos", "e.filles.chemises_et_t_shirts.polos"],
    [/debardeur|sans manches/, "f.vet.hauts.debardeurs", "h.vet.hauts.debardeurs", "e.filles.chemises_et_t_shirts.chemises_sans_manches"],
    [/crop|top court/, "f.vet.hauts.tops_courts", "h.vet.hauts.t_shirts", "e.filles.chemises_et_t_shirts.t_shirts"],
    [/body/, "f.vet.hauts.bodies", "h.vet.hauts.t_shirts", "e.filles.bebe_filles.bodies"],
    [/t shirt|tee shirt|tshirt|^tee/, "f.vet.hauts.t_shirts", "h.vet.hauts.t_shirts", "e.filles.chemises_et_t_shirts.t_shirts"],
    [/top|haut/, "f.vet.hauts.autres_hauts", "h.vet.hauts.t_shirts", "e.filles.chemises_et_t_shirts.autre"],
    [/sac a dos/, "f.sacs.sacs_a_dos", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/banane/, "f.sacs.sacs_banane", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/besace|sacoche/, "f.sacs.besaces", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/bandouliere/, "f.sacs.sacs_a_bandouliere", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/pochette/, "f.sacs.pochettes", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/porte monnaie|portefeuille/, "f.sacs.porte_monnaie", "h.sacs", "e.filles.porte_monnaie"],
    [/sac a main/, "f.sacs.sacs_a_main", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/cabas|tote|fourre tout/, "f.sacs.sacs_fourre_tout", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/sac/, "f.sacs", "h.sacs", "e.filles.sacs_et_sacs_a_dos"],
    [/casquette/, "f.chapeaux.casquettes", "h.chapeaux", "e.filles.chapeaux_et_casquettes"],
    [/bonnet/, "f.chapeaux.bonnets", "h.chapeaux", "e.filles.chapeaux_et_casquettes"],
    [/cagoule/, "f.chapeaux.cagoules", "h.chapeaux", "e.filles.chapeaux_et_casquettes"],
    [/bandeau/, "f.chapeaux.bandeaux", "h.chapeaux", "e.filles.chapeaux_et_casquettes"],
    [/chapeau|bob/, "f.chapeaux.chapeaux", "h.chapeaux", "e.filles.chapeaux_et_casquettes"],
    [/ceinture|echarpe|foulard|cravate|montre|bijou|lunette|gant/, "f.accessoires", "h.accessoires", "e.filles.autres"],
  ];
  for (const [re, f, h, e] of rules) {
    if (!re.test(t)) continue;
    const key = side === "h" ? h : side === "f" ? f : e;
    // Une sous-catégorie pas encore capturée remonte à sa catégorie parente.
    return currentKey(key);
  }
  return null;
}
