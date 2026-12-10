/**
 * Catalogue façon Vinted : rayons, catégories, tailles et mesures.
 *
 * Source : l'arborescence publique de vinted.fr (Femmes > Vêtements > …),
 * reprise de mémoire puis à confirmer avec les captures de l'utilisateur.
 * Tout est ici, en données : corriger un libellé ou ajouter une catégorie
 * ne demande aucune modification de la base.
 *
 * En base, une catégorie n'est créée (table categories, propre au compte)
 * que lorsqu'un article l'utilise : clé = `key` ci-dessous.
 */

export type SizeSystem =
  | "femme_lettres"
  | "femme_jeans"
  | "homme_lettres"
  | "homme_jeans"
  | "homme_costume"
  | "chaussures_femme"
  | "chaussures_homme"
  | "chaussures_enfant"
  | "enfant_age"
  | "bebe_age"
  | "soutien_gorge"
  | "taille_unique";

export type MeasureKey =
  | "aisselle_aisselle"
  | "longueur"
  | "manche"
  | "epaules"
  | "tour_taille"
  | "hanches"
  | "entrejambe"
  | "cuisse"
  | "bas_jambe"
  | "longueur_semelle"
  | "largeur"
  | "hauteur"
  | "profondeur";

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

const range = (from: number, to: number, step = 1) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const half = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n)},5`);

/** Libellés de taille proposés, dans l'ordre de Vinted. « Autre » permet toujours une saisie libre. */
export const SIZE_SYSTEMS: Record<SizeSystem, { label: string; sizes: string[] }> = {
  femme_lettres: {
    label: "Tailles femme",
    sizes: [
      "XXXS / 30 / 2",
      "XXS / 32 / 4",
      "XS / 34 / 6",
      "S / 36 / 8",
      "M / 38 / 10",
      "L / 40 / 12",
      "XL / 42 / 14",
      "XXL / 44 / 16",
      "XXXL / 46 / 18",
      "4XL / 48 / 20",
      "5XL / 50 / 22",
      "6XL / 52 / 24",
      "Taille unique",
    ],
  },
  femme_jeans: {
    label: "Jeans femme",
    sizes: [...range(23, 36).map((w) => `W${w}`), "W38", "W40", "Taille unique"],
  },
  homme_lettres: {
    label: "Tailles homme",
    sizes: ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL", "6XL", "Taille unique"],
  },
  homme_jeans: {
    label: "Jeans et pantalons homme",
    sizes: [...range(26, 40).map((w) => `W${w}`), "W42", "W44", "W46", "Taille unique"],
  },
  homme_costume: {
    label: "Costumes homme",
    sizes: range(42, 62, 2).map(String),
  },
  chaussures_femme: { label: "Pointures femme", sizes: range(34, 43, 0.5).map(half) },
  chaussures_homme: { label: "Pointures homme", sizes: range(38, 49, 0.5).map(half) },
  chaussures_enfant: { label: "Pointures enfant", sizes: range(16, 39).map(String) },
  enfant_age: {
    label: "Âge enfant",
    sizes: [
      "2 ans / 92 cm",
      "3 ans / 98 cm",
      "4 ans / 104 cm",
      "5 ans / 110 cm",
      "6 ans / 116 cm",
      "7 ans / 122 cm",
      "8 ans / 128 cm",
      "9 ans / 134 cm",
      "10 ans / 140 cm",
      "11 ans / 146 cm",
      "12 ans / 152 cm",
      "13 ans / 158 cm",
      "14 ans / 164 cm",
      "15 ans / 170 cm",
      "16 ans / 176 cm",
    ],
  },
  bebe_age: {
    label: "Âge bébé",
    sizes: ["Prématuré", "Naissance / 50 cm", "1 mois / 56 cm", "3 mois / 62 cm", "6 mois / 68 cm", "9 mois / 74 cm", "12 mois / 80 cm", "18 mois / 86 cm", "24 mois / 92 cm"],
  },
  soutien_gorge: {
    label: "Soutiens-gorge",
    sizes: ["80A", "80B", "80C", "85A", "85B", "85C", "85D", "90A", "90B", "90C", "90D", "95B", "95C", "95D", "100C", "100D"],
  },
  taille_unique: { label: "Taille unique", sizes: ["Taille unique"] },
};

export interface CatalogNode {
  key: string;
  label: string;
  children?: CatalogNode[];
  /** Système de tailles (hérité par les enfants s'il n'est pas redéfini). */
  sizes?: SizeSystem;
  /** Mesures proposées (héritées par les enfants si absentes). */
  measures?: MeasureKey[];
}

const HAUT: MeasureKey[] = ["aisselle_aisselle", "longueur", "manche", "epaules"];
const BAS: MeasureKey[] = ["tour_taille", "longueur", "entrejambe", "cuisse", "bas_jambe"];
const SHORT: MeasureKey[] = ["tour_taille", "longueur", "entrejambe"];
const JUPE: MeasureKey[] = ["tour_taille", "longueur", "hanches"];
const ROBE: MeasureKey[] = ["aisselle_aisselle", "longueur", "tour_taille"];
const MAILLOT: MeasureKey[] = ["tour_taille", "hanches", "longueur"];
const SAC: MeasureKey[] = ["largeur", "hauteur", "profondeur"];
const PIEDS: MeasureKey[] = ["longueur_semelle"];

/** Construit des feuilles sans répéter le préfixe de clé. */
const leaves = (prefix: string, labels: string[], extra: Partial<CatalogNode> = {}): CatalogNode[] =>
  labels.map((label) => ({ key: `${prefix}.${slug(label)}`, label, ...extra }));

export function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export const CATALOG: CatalogNode[] = [
  {
    key: "f",
    label: "Femmes",
    children: [
      {
        key: "f.vet",
        label: "Vêtements",
        sizes: "femme_lettres",
        children: [
          {
            key: "f.vet.manteaux",
            label: "Manteaux et vestes",
            measures: HAUT,
            children: leaves("f.vet.manteaux", ["Manteaux", "Vestes", "Doudounes", "Parkas", "Trenchs", "Blousons", "Vestes en jean", "Capes et ponchos", "Gilets sans manches"]),
          },
          {
            key: "f.vet.sweats",
            label: "Sweats et sweats à capuche",
            measures: HAUT,
            children: leaves("f.vet.sweats", ["Sweats", "Sweats à capuche", "Pulls", "Cardigans", "Gilets", "Pulls col roulé", "Autres sweats"]),
          },
          {
            key: "f.vet.blazers",
            label: "Blazers et tailleurs",
            measures: HAUT,
            children: leaves("f.vet.blazers", ["Blazers", "Tailleurs pantalon", "Tailleurs jupe", "Autres ensembles"]),
          },
          { key: "f.vet.robes", label: "Robes", measures: ROBE, children: leaves("f.vet.robes", ["Mini", "Midi", "Longues", "Robes de soirée", "Robes d’été", "Robes en jean", "Autres robes"]) },
          { key: "f.vet.jupes", label: "Jupes", measures: JUPE, children: leaves("f.vet.jupes", ["Minijupes", "Jupes midi", "Jupes longues", "Jupes en jean", "Autres jupes"]) },
          {
            key: "f.vet.hauts",
            label: "Hauts et t-shirts",
            measures: HAUT,
            children: leaves("f.vet.hauts", ["T-shirts", "Débardeurs", "Chemises", "Blouses", "Tuniques", "Tops courts", "Bodies", "Hauts à manches longues", "Polos", "Autres hauts"]),
          },
          { key: "f.vet.jeans", label: "Jeans", sizes: "femme_jeans", measures: BAS, children: leaves("f.vet.jeans", ["Jeans slim", "Jeans droits", "Jeans flare", "Jeans mom", "Jeans larges", "Jeans boyfriend", "Autres jeans"]) },
          {
            key: "f.vet.pantalons",
            label: "Pantalons et leggings",
            measures: BAS,
            children: leaves("f.vet.pantalons", ["Pantalons droits", "Pantalons larges", "Pantalons skinny", "Pantalons chino", "Pantacourts", "Leggings", "Joggings", "Autres pantalons"]),
          },
          { key: "f.vet.shorts", label: "Shorts", measures: SHORT, children: leaves("f.vet.shorts", ["Shorts en jean", "Shorts taille haute", "Bermudas", "Autres shorts"]) },
          { key: "f.vet.jupes_shorts", label: "Jupes-shorts", measures: SHORT },
          { key: "f.vet.combinaisons", label: "Combinaisons et combishorts", measures: ROBE, children: leaves("f.vet.combinaisons", ["Combinaisons", "Combishorts", "Salopettes"]) },
          {
            key: "f.vet.maillots",
            label: "Maillots de bain",
            measures: MAILLOT,
            children: leaves("f.vet.maillots", ["Une pièce", "Bikinis et tankinis", "Paréos et couvre-maillots", "Autres maillots de bain"]),
          },
          {
            key: "f.vet.lingerie",
            label: "Lingerie et pyjamas",
            children: [
              { key: "f.vet.lingerie.soutiens_gorge", label: "Soutiens-gorge", sizes: "soutien_gorge" },
              ...leaves("f.vet.lingerie", ["Culottes", "Ensembles", "Pyjamas", "Nuisettes", "Peignoirs", "Collants", "Chaussettes", "Autres"]),
            ],
          },
          { key: "f.vet.maternite", label: "Maternité" },
          {
            key: "f.vet.sport",
            label: "Vêtements de sport",
            children: leaves("f.vet.sport", ["Hauts et t-shirts de sport", "Brassières", "Leggings de sport", "Shorts de sport", "Survêtements", "Vestes de sport", "Autres vêtements de sport"]),
          },
          { key: "f.vet.costumes", label: "Costumes et tenues particulières" },
          { key: "f.vet.autres", label: "Autres" },
        ],
      },
      {
        key: "f.chaussures",
        label: "Chaussures",
        sizes: "chaussures_femme",
        measures: PIEDS,
        children: leaves("f.chaussures", ["Baskets", "Bottes", "Bottines", "Escarpins", "Sandales", "Ballerines", "Mocassins", "Mules et sabots", "Espadrilles", "Chaussures de sport", "Tongs", "Autres chaussures"]),
      },
      { key: "f.sacs", label: "Sacs", sizes: "taille_unique", measures: SAC, children: leaves("f.sacs", ["Sacs à main", "Sacs à dos", "Sacs bandoulière", "Cabas", "Pochettes", "Portefeuilles", "Autres sacs"]) },
      {
        key: "f.accessoires",
        label: "Accessoires",
        sizes: "taille_unique",
        children: leaves("f.accessoires", ["Bijoux", "Montres", "Ceintures", "Chapeaux et casquettes", "Écharpes et foulards", "Lunettes de soleil", "Gants", "Accessoires pour cheveux", "Autres accessoires"]),
      },
    ],
  },
  {
    key: "h",
    label: "Hommes",
    children: [
      {
        key: "h.vet",
        label: "Vêtements",
        sizes: "homme_lettres",
        children: [
          { key: "h.vet.jeans", label: "Jeans", sizes: "homme_jeans", measures: BAS, children: leaves("h.vet.jeans", ["Jeans slim", "Jeans droits", "Jeans skinny", "Jeans larges", "Autres jeans"]) },
          {
            key: "h.vet.manteaux",
            label: "Manteaux et vestes",
            measures: HAUT,
            children: leaves("h.vet.manteaux", ["Manteaux", "Vestes", "Doudounes", "Parkas", "Blousons", "Vestes en jean", "Coupe-vent", "Gilets sans manches"]),
          },
          {
            key: "h.vet.hauts",
            label: "Hauts et t-shirts",
            measures: HAUT,
            children: leaves("h.vet.hauts", ["T-shirts", "Chemises", "Polos", "Débardeurs", "Hauts à manches longues", "Autres hauts"]),
          },
          {
            key: "h.vet.costumes",
            label: "Costumes et blazers",
            sizes: "homme_costume",
            measures: HAUT,
            children: leaves("h.vet.costumes", ["Blazers", "Costumes", "Pantalons de costume", "Gilets de costume"]),
          },
          {
            key: "h.vet.sweats",
            label: "Sweats et pulls",
            measures: HAUT,
            children: leaves("h.vet.sweats", ["Sweats", "Sweats à capuche", "Pulls", "Cardigans", "Pulls col roulé", "Autres"]),
          },
          { key: "h.vet.pantalons", label: "Pantalons", sizes: "homme_jeans", measures: BAS, children: leaves("h.vet.pantalons", ["Chinos", "Pantalons cargo", "Joggings", "Pantalons habillés", "Autres pantalons"]) },
          { key: "h.vet.shorts", label: "Shorts", measures: SHORT, children: leaves("h.vet.shorts", ["Shorts en jean", "Shorts chino", "Shorts cargo", "Autres shorts"]) },
          { key: "h.vet.sous_vetements", label: "Sous-vêtements et chaussettes" },
          { key: "h.vet.pyjamas", label: "Pyjamas" },
          { key: "h.vet.maillots", label: "Maillots de bain", measures: SHORT, children: leaves("h.vet.maillots", ["Shorts de bain", "Slips de bain", "Boxers de bain", "Autres maillots de bain"]) },
          {
            key: "h.vet.sport",
            label: "Vêtements de sport et accessoires",
            children: leaves("h.vet.sport", ["Hauts et t-shirts de sport", "Shorts de sport", "Survêtements", "Vestes de sport", "Maillots de football", "Autres vêtements de sport"]),
          },
          { key: "h.vet.tenues", label: "Costumes et tenues particulières" },
          { key: "h.vet.autres", label: "Autres" },
        ],
      },
      {
        key: "h.chaussures",
        label: "Chaussures",
        sizes: "chaussures_homme",
        measures: PIEDS,
        children: leaves("h.chaussures", ["Baskets", "Bottes", "Chaussures habillées", "Mocassins", "Sandales", "Chaussures de sport", "Tongs", "Autres chaussures"]),
      },
      {
        key: "h.accessoires",
        label: "Accessoires",
        sizes: "taille_unique",
        children: leaves("h.accessoires", ["Sacs", "Ceintures", "Casquettes et chapeaux", "Écharpes", "Montres", "Bijoux", "Lunettes de soleil", "Cravates et nœuds papillon", "Portefeuilles", "Autres accessoires"]),
      },
    ],
  },
  {
    key: "e",
    label: "Enfants",
    children: [
      {
        key: "e.filles",
        label: "Filles",
        sizes: "enfant_age",
        children: [
          ...leaves("e.filles", ["Hauts et t-shirts", "Sweats et pulls", "Robes", "Jupes", "Pantalons et jeans", "Shorts", "Manteaux et vestes", "Maillots de bain", "Pyjamas", "Vêtements de sport", "Ensembles"]),
          { key: "e.filles.chaussures", label: "Chaussures", sizes: "chaussures_enfant", measures: PIEDS },
          { key: "e.filles.bebe", label: "Vêtements bébé", sizes: "bebe_age" },
          { key: "e.filles.autres", label: "Autres" },
        ],
      },
      {
        key: "e.garcons",
        label: "Garçons",
        sizes: "enfant_age",
        children: [
          ...leaves("e.garcons", ["Hauts et t-shirts", "Sweats et pulls", "Chemises", "Pantalons et jeans", "Shorts", "Manteaux et vestes", "Maillots de bain", "Pyjamas", "Vêtements de sport", "Ensembles"]),
          { key: "e.garcons.chaussures", label: "Chaussures", sizes: "chaussures_enfant", measures: PIEDS },
          { key: "e.garcons.bebe", label: "Vêtements bébé", sizes: "bebe_age" },
          { key: "e.garcons.autres", label: "Autres" },
        ],
      },
    ],
  },
];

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
(function walk(nodes: CatalogNode[], parents: string[], sizes: SizeSystem | null, measures: MeasureKey[]) {
  for (const n of nodes) {
    const s = n.sizes ?? sizes;
    const m = n.measures ?? measures;
    const labels = [...parents, n.label];
    INDEX.set(n.key, { key: n.key, path: labels.join(" > "), labels, sizes: s, measures: m, isLeaf: !n.children?.length });
    if (n.children) walk(n.children, labels, s, m);
  }
})(CATALOG, [], null, []);

export function resolveCategory(key: string | null | undefined): ResolvedCategory | null {
  return key ? (INDEX.get(key) ?? null) : null;
}

export function childrenOf(key: string | null): CatalogNode[] {
  if (!key) return CATALOG;
  const find = (nodes: CatalogNode[]): CatalogNode | undefined => {
    for (const n of nodes) {
      if (n.key === key) return n;
      const f = n.children && find(n.children);
      if (f) return f;
    }
  };
  return find(CATALOG)?.children ?? [];
}

/** Toutes les catégories du catalogue (pour la recherche rapide). */
export function allCategories(): ResolvedCategory[] {
  return [...INDEX.values()];
}

export function sizesFor(key: string | null | undefined): string[] {
  const c = resolveCategory(key);
  return c?.sizes ? SIZE_SYSTEMS[c.sizes].sizes : [];
}

/**
 * Retrouve l'option de taille correspondant à ce qui est écrit sur l'étiquette :
 * « M » → « M / 38 / 10 », « 38 » → « M / 38 / 10 », « 32 » (jean) → « W32 ».
 */
export function matchSize(key: string | null | undefined, written: string | null | undefined): string | null {
  if (!written) return null;
  const options = sizesFor(key);
  const w = written.trim().toUpperCase().replace(/\s+/g, "");
  if (!options.length) return written.trim();
  for (const o of options) {
    const parts = o.toUpperCase().split("/").map((p) => p.trim().replace(/\s+/g, ""));
    if (parts.includes(w) || o.toUpperCase().replace(/\s+/g, "") === w) return o;
  }
  // Jeans : « 32 » → W32 ; « W32 L34 », « 32/34 » → W32/L34 (le L de l'étiquette est gardé pour l'annonce).
  const waist = /^W?(\d{2})(?:\/?L?(\d{2}))?$/.exec(w);
  if (waist) {
    const hit = options.find((o) => o === `W${waist[1]}`);
    if (hit) return waist[2] ? `${hit}/L${waist[2]}` : hit;
  }
  // Enfants : « 8 ANS », « 8A », « 128 » → « 8 ans / 128 cm ».
  const age = /^(\d{1,2})(?:ANS?|A|Y|YEARS?)$/.exec(w);
  if (age) {
    const hit = options.find((o) => o.startsWith(`${age[1]} ans`));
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
  const side = audience === "homme" ? "h" : audience === "enfant" ? "e.filles" : "f";
  const rules: [RegExp, string, string, string][] = [
    // [motif, femme, homme, enfant]
    [/bikini|tankini|deux pieces/, "f.vet.maillots.bikinis_et_tankinis", "h.vet.maillots.autres_maillots_de_bain", "e.filles.maillots_de_bain"],
    [/maillot de bain|une piece|maillot une/, "f.vet.maillots.une_piece", "h.vet.maillots.shorts_de_bain", "e.filles.maillots_de_bain"],
    [/short de bain|boxer de bain|slip de bain/, "f.vet.maillots.autres_maillots_de_bain", "h.vet.maillots.shorts_de_bain", "e.garcons.maillots_de_bain"],
    [/soutien gorge/, "f.vet.lingerie.soutiens_gorge", "h.vet.sous_vetements", "e.filles.autres"],
    [/basket|sneaker/, "f.chaussures.baskets", "h.chaussures.baskets", "e.filles.chaussures"],
    [/bottine/, "f.chaussures.bottines", "h.chaussures.bottes", "e.filles.chaussures"],
    [/botte/, "f.chaussures.bottes", "h.chaussures.bottes", "e.filles.chaussures"],
    [/sandale/, "f.chaussures.sandales", "h.chaussures.sandales", "e.filles.chaussures"],
    [/escarpin/, "f.chaussures.escarpins", "h.chaussures.chaussures_habillees", "e.filles.chaussures"],
    [/chaussure|mocassin|derby/, "f.chaussures.autres_chaussures", "h.chaussures.autres_chaussures", "e.filles.chaussures"],
    [/doudoune/, "f.vet.manteaux.doudounes", "h.vet.manteaux.doudounes", "e.filles.manteaux_et_vestes"],
    [/parka/, "f.vet.manteaux.parkas", "h.vet.manteaux.parkas", "e.filles.manteaux_et_vestes"],
    [/veste en jean/, "f.vet.manteaux.vestes_en_jean", "h.vet.manteaux.vestes_en_jean", "e.filles.manteaux_et_vestes"],
    [/blazer/, "f.vet.blazers.blazers", "h.vet.costumes.blazers", "e.filles.manteaux_et_vestes"],
    [/manteau|trench/, "f.vet.manteaux.manteaux", "h.vet.manteaux.manteaux", "e.filles.manteaux_et_vestes"],
    [/blouson|veste|coupe vent/, "f.vet.manteaux.vestes", "h.vet.manteaux.vestes", "e.filles.manteaux_et_vestes"],
    [/robe/, "f.vet.robes.autres_robes", "f.vet.robes.autres_robes", "e.filles.robes"],
    [/jupe/, "f.vet.jupes.autres_jupes", "f.vet.jupes.autres_jupes", "e.filles.jupes"],
    [/combishort/, "f.vet.combinaisons.combishorts", "h.vet.autres", "e.filles.ensembles"],
    [/combinaison|salopette/, "f.vet.combinaisons.combinaisons", "h.vet.autres", "e.filles.ensembles"],
    [/survetement/, "f.vet.sport.survetements", "h.vet.sport.survetements", "e.filles.vetements_de_sport"],
    [/legging/, "f.vet.pantalons.leggings", "h.vet.pantalons.autres_pantalons", "e.filles.pantalons_et_jeans"],
    [/jogging/, "f.vet.pantalons.joggings", "h.vet.pantalons.joggings", "e.filles.pantalons_et_jeans"],
    [/bermuda/, "f.vet.shorts.bermudas", "h.vet.shorts.autres_shorts", "e.filles.shorts"],
    [/short/, "f.vet.shorts.autres_shorts", "h.vet.shorts.autres_shorts", "e.filles.shorts"],
    [/jean/, "f.vet.jeans.autres_jeans", "h.vet.jeans.autres_jeans", "e.filles.pantalons_et_jeans"],
    [/chino/, "f.vet.pantalons.pantalons_chino", "h.vet.pantalons.chinos", "e.filles.pantalons_et_jeans"],
    [/cargo/, "f.vet.pantalons.autres_pantalons", "h.vet.pantalons.pantalons_cargo", "e.filles.pantalons_et_jeans"],
    [/pantalon/, "f.vet.pantalons.autres_pantalons", "h.vet.pantalons.autres_pantalons", "e.filles.pantalons_et_jeans"],
    [/capuche|hoodie/, "f.vet.sweats.sweats_a_capuche", "h.vet.sweats.sweats_a_capuche", "e.filles.sweats_et_pulls"],
    [/sweat/, "f.vet.sweats.sweats", "h.vet.sweats.sweats", "e.filles.sweats_et_pulls"],
    [/col roule/, "f.vet.sweats.pulls_col_roule", "h.vet.sweats.pulls_col_roule", "e.filles.sweats_et_pulls"],
    [/cardigan|gilet/, "f.vet.sweats.cardigans", "h.vet.sweats.cardigans", "e.filles.sweats_et_pulls"],
    [/pull/, "f.vet.sweats.pulls", "h.vet.sweats.pulls", "e.filles.sweats_et_pulls"],
    [/chemise/, "f.vet.hauts.chemises", "h.vet.hauts.chemises", "e.garcons.chemises"],
    [/blouse/, "f.vet.hauts.blouses", "h.vet.hauts.chemises", "e.filles.hauts_et_t_shirts"],
    [/polo/, "f.vet.hauts.polos", "h.vet.hauts.polos", "e.filles.hauts_et_t_shirts"],
    [/debardeur/, "f.vet.hauts.debardeurs", "h.vet.hauts.debardeurs", "e.filles.hauts_et_t_shirts"],
    [/maillot de foot|maillot de football/, "f.vet.sport.hauts_et_t_shirts_de_sport", "h.vet.sport.maillots_de_football", "e.garcons.vetements_de_sport"],
    [/crop|top court/, "f.vet.hauts.tops_courts", "h.vet.hauts.autres_hauts", "e.filles.hauts_et_t_shirts"],
    [/body/, "f.vet.hauts.bodies", "h.vet.hauts.autres_hauts", "e.filles.hauts_et_t_shirts"],
    [/t shirt|tee shirt|tshirt|^tee/, "f.vet.hauts.t_shirts", "h.vet.hauts.t_shirts", "e.filles.hauts_et_t_shirts"],
    [/top|haut/, "f.vet.hauts.autres_hauts", "h.vet.hauts.autres_hauts", "e.filles.hauts_et_t_shirts"],
    [/sac/, "f.sacs.autres_sacs", "h.accessoires.sacs", "e.filles.autres"],
    [/ceinture/, "f.accessoires.ceintures", "h.accessoires.ceintures", "e.filles.autres"],
    [/casquette|chapeau|bonnet/, "f.accessoires.chapeaux_et_casquettes", "h.accessoires.casquettes_et_chapeaux", "e.filles.autres"],
    [/echarpe|foulard/, "f.accessoires.echarpes_et_foulards", "h.accessoires.echarpes", "e.filles.autres"],
  ];
  for (const [re, f, h, e] of rules) {
    if (!re.test(t)) continue;
    const key = side === "h" ? h : side === "f" ? f : e;
    return INDEX.has(key) ? key : null;
  }
  return null;
}
