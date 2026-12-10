/**
 * Arbre des catégories, comme sur Vinted (rayon > famille > catégorie > …).
 *
 * Fichier de DONNÉES : corriger un libellé ou ajouter une catégorie se fait
 * ici, sans toucher à la logique (src/lib/catalog/vinted.ts). La clé d'une
 * feuille est fabriquée depuis son libellé : si vous RENOMMEZ une catégorie
 * déjà utilisée, ajoutez l'ancienne clé dans LEGACY_KEYS (en bas) pour que
 * les articles existants la retrouvent.
 *
 * Sources :
 * - Hommes > Vêtements (familles et sous-catégories Jeans, Manteaux et vestes,
 *   Hauts et t-shirts, Costumes et blazers, Sweats et pulls), Hommes >
 *   Chaussures, et les familles du rayon : captures Vinted de l'utilisateur
 *   (déc. 2026). Ce qui en vient est marqué « capture ».
 * - Le reste (Femmes, Enfants, sous-niveaux non capturés) : arborescence
 *   publique de vinted.fr, à confirmer avec d'autres captures.
 */

import type { SizeSystem } from "./sizes";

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

export interface CatalogNode {
  key: string;
  label: string;
  children?: CatalogNode[];
  /** Système de tailles (hérité par les enfants s'il n'est pas redéfini). */
  sizes?: SizeSystem;
  /** Mesures proposées (héritées par les enfants si absentes). */
  measures?: MeasureKey[];
}

export function slug(s: string): string {
  return s
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

/** Construit des feuilles sans répéter le préfixe de clé. */
const leaves = (prefix: string, labels: string[], extra: Partial<CatalogNode> = {}): CatalogNode[] =>
  labels.map((label) => ({ key: `${prefix}.${slug(label)}`, label, ...extra }));

/** Nœud avec sous-catégories construites depuis une liste de libellés. */
const node = (key: string, label: string, children: string[] | CatalogNode[], extra: Partial<CatalogNode> = {}): CatalogNode => ({
  key,
  label,
  ...extra,
  children: children.length && typeof children[0] === "string" ? leaves(key, children as string[]) : (children as CatalogNode[]),
});

// Mesures à plat proposées selon le type de vêtement.
const HAUT: MeasureKey[] = ["aisselle_aisselle", "longueur", "manche", "epaules"];
const SANS_MANCHE: MeasureKey[] = ["aisselle_aisselle", "longueur", "epaules"];
const BAS: MeasureKey[] = ["tour_taille", "longueur", "entrejambe", "cuisse", "bas_jambe"];
const SHORT: MeasureKey[] = ["tour_taille", "longueur", "entrejambe"];
const JUPE: MeasureKey[] = ["tour_taille", "longueur", "hanches"];
const ROBE: MeasureKey[] = ["aisselle_aisselle", "longueur", "tour_taille"];
const COMBI: MeasureKey[] = ["aisselle_aisselle", "longueur", "tour_taille", "entrejambe"];
const MAILLOT: MeasureKey[] = ["tour_taille", "hanches", "longueur"];
const SAC: MeasureKey[] = ["largeur", "hauteur", "profondeur"];
const PIEDS: MeasureKey[] = ["longueur_semelle"];

// ---------------------------------------------------------------- FEMMES

const FEMMES: CatalogNode = {
  key: "f",
  label: "Femmes",
  children: [
    {
      key: "f.vet",
      label: "Vêtements",
      sizes: "femme_lettres",
      children: [
        node(
          "f.vet.manteaux",
          "Manteaux et vestes",
          [
            node("f.vet.manteaux.manteaux", "Manteaux", ["Duffle-coats", "Manteaux en fausse fourrure", "Pardessus et manteaux longs", "Parkas", "Cabans", "Imperméables", "Trenchs", "Autres manteaux"]),
            { key: "f.vet.manteaux.gilets_sans_manches", label: "Vestes sans manches", measures: SANS_MANCHE },
            node("f.vet.manteaux.vestes", "Vestes", [
              "Blousons aviateur",
              "Vestes en jean",
              "Vestes militaires et utilitaires",
              "Vestes polaires",
              "Doudounes",
              "Vestes matelassées",
              "Vestes en cuir",
              "Vestes chemises",
              "Vestes de ski et snowboard",
              "Vestes coupe-vent",
              "Blousons teddy",
              "Autres vestes",
            ]),
            { key: "f.vet.manteaux.capes_et_ponchos", label: "Capes et ponchos" },
          ],
          { measures: HAUT },
        ),
        node(
          "f.vet.sweats",
          "Sweats et pulls",
          ["Sweats", "Sweats à capuche", "Pulls", "Pulls col roulé", "Pulls col V", "Cardigans", "Gilets", "Boléros", "Kimonos", "Autres sweats et pulls"],
          { measures: HAUT },
        ),
        node("f.vet.blazers", "Blazers et tailleurs", ["Blazers", "Tailleurs pantalon", "Tailleurs jupe", "Pièces de tailleur séparées", "Autres ensembles"], { measures: HAUT }),
        node(
          "f.vet.robes",
          "Robes",
          ["Mini", "Midi", "Longues", "Robes de soirée", "Robes d’été", "Robes d’hiver", "Robes chemises", "Robes en jean", "Petites robes noires", "Robes sans bretelles", "Autres robes"],
          { measures: ROBE },
        ),
        node("f.vet.jupes", "Jupes", ["Minijupes", "Jupes midi", "Jupes longues", "Jupes en jean", "Jupes asymétriques", "Jupes plissées", "Autres jupes"], { measures: JUPE }),
        node(
          "f.vet.hauts",
          "Hauts et t-shirts",
          [
            "T-shirts",
            "Débardeurs",
            "Chemises",
            "Blouses",
            "Tuniques",
            "Tops courts",
            "Bodies",
            "Hauts à manches longues",
            "Tops épaules dénudées",
            "Tops dos nu",
            "Cols roulés",
            "Polos",
            "Autres hauts",
          ],
          { measures: HAUT },
        ),
        node(
          "f.vet.jeans",
          "Jeans",
          ["Jeans skinny", "Jeans slim", "Jeans droits", "Jeans flare", "Jeans mom", "Jeans larges", "Jeans boyfriend", "Jeans taille haute", "Jeans troués", "Jeans courts", "Autres jeans"],
          { sizes: "jeans", measures: BAS },
        ),
        node(
          "f.vet.pantalons",
          "Pantalons et leggings",
          ["Pantalons droits", "Pantalons larges", "Pantalons skinny", "Pantalons chino", "Pantalons en cuir", "Pantacourts", "Sarouels", "Leggings", "Joggings", "Autres pantalons"],
          { measures: BAS },
        ),
        node("f.vet.shorts", "Shorts", ["Shorts en jean", "Shorts taille haute", "Shorts taille basse", "Shorts cargo", "Bermudas", "Autres shorts"], { measures: SHORT }),
        { key: "f.vet.jupes_shorts", label: "Jupes-shorts", measures: SHORT },
        node("f.vet.combinaisons", "Combinaisons et combishorts", ["Combinaisons", "Combishorts", "Salopettes"], { measures: COMBI }),
        node("f.vet.maillots", "Maillots de bain", ["Une pièce", "Bikinis et tankinis", "Paréos et couvre-maillots", "Autres maillots de bain"], { measures: MAILLOT }),
        {
          key: "f.vet.lingerie",
          label: "Lingerie et pyjamas",
          children: [
            { key: "f.vet.lingerie.soutiens_gorge", label: "Soutiens-gorge", sizes: "soutien_gorge" },
            ...leaves("f.vet.lingerie", ["Culottes", "Ensembles", "Gaines", "Pyjamas", "Nuisettes", "Peignoirs", "Collants", "Chaussettes", "Accessoires de lingerie", "Autres"]),
          ],
        },
        node("f.vet.maternite", "Maternité", ["Hauts", "Robes", "Jupes", "Pantalons", "Shorts", "Sweats et pulls", "Manteaux et vestes", "Maillots de bain", "Lingerie et pyjamas", "Autres"]),
        node("f.vet.sport", "Vêtements de sport", [
          "Hauts et t-shirts de sport",
          "Sweats de sport",
          "Brassières",
          "Leggings de sport",
          "Shorts de sport",
          "Jupes et robes de sport",
          "Survêtements",
          "Vestes de sport",
          "Accessoires de sport",
          "Autres vêtements de sport",
        ]),
        { key: "f.vet.costumes", label: "Vêtements spécialisés et costumes" },
        { key: "f.vet.autres", label: "Autres" },
      ],
    },
    node(
      "f.chaussures",
      "Chaussures",
      [
        ...leaves("f.chaussures", ["Baskets", "Ballerines", "Mocassins et chaussures bateau"]),
        node("f.chaussures.bottes", "Bottes", ["Bottines", "Bottes mi-mollet", "Bottes hautes", "Cuissardes", "Bottes de neige", "Bottes de pluie", "Autres bottes"]),
        ...leaves("f.chaussures", [
          "Escarpins",
          "Chaussures à talons",
          "Chaussures à lacets",
          "Babies et Mary Jane",
          "Mules et sabots",
          "Espadrilles",
          "Sandales",
          "Claquettes et tongs",
          "Chaussons et pantoufles",
        ]),
        node("f.chaussures.sport", "Chaussures de sport", ["Running", "Randonnée", "Fitness", "Tennis", "Danse", "Autres chaussures de sport"]),
        { key: "f.chaussures.autres_chaussures", label: "Autres chaussures" },
      ],
      { sizes: "chaussures_femme", measures: PIEDS },
    ),
    node(
      "f.sacs",
      "Sacs",
      ["Sacs à main", "Sacs à dos", "Sacs bandoulière", "Cabas", "Sacs seau", "Sacs banane", "Pochettes", "Sacs de plage", "Sacs de sport", "Sacs de voyage", "Trousses", "Portefeuilles", "Autres sacs"],
      { sizes: "taille_unique", measures: SAC },
    ),
    node(
      "f.accessoires",
      "Accessoires",
      [
        "Bijoux",
        "Montres",
        "Ceintures",
        "Chapeaux et casquettes",
        "Écharpes et foulards",
        "Lunettes de soleil",
        "Gants",
        "Accessoires pour cheveux",
        "Porte-clés",
        "Parapluies",
        "Autres accessoires",
      ],
      { sizes: "taille_unique" },
    ),
    node("f.beaute", "Beauté", ["Maquillage", "Parfums", "Soins du visage", "Soins du corps", "Soins des cheveux", "Accessoires de beauté", "Autres"], { sizes: "taille_unique" }),
  ],
};

// ---------------------------------------------------------------- HOMMES

const HOMMES: CatalogNode = {
  key: "h",
  label: "Hommes",
  children: [
    {
      key: "h.vet",
      label: "Vêtements",
      sizes: "homme_lettres",
      children: [
        // capture : Jeans > Jeans skinny, Jeans slim, Jeans coupe droite
        node("h.vet.jeans", "Jeans", ["Jeans skinny", "Jeans slim", "Jeans coupe droite"], { sizes: "jeans", measures: BAS }),
        // capture : Manteaux, Vestes sans manches, Vestes, Ponchos
        node(
          "h.vet.manteaux",
          "Manteaux et vestes",
          [
            node("h.vet.manteaux.manteaux", "Manteaux", ["Duffle-coats", "Pardessus et manteaux longs", "Parkas", "Cabans", "Imperméables", "Trenchs", "Autres manteaux"]),
            { key: "h.vet.manteaux.gilets_sans_manches", label: "Vestes sans manches", measures: SANS_MANCHE },
            node("h.vet.manteaux.vestes", "Vestes", [
              "Blousons aviateur",
              "Vestes en jean",
              "Vestes militaires et utilitaires",
              "Vestes polaires",
              "Vestes Harrington",
              "Doudounes",
              "Vestes matelassées",
              "Vestes en cuir",
              "Vestes chemises",
              "Vestes de ski et snowboard",
              "Vestes coupe-vent",
              "Blousons teddy",
              "Autres vestes",
            ]),
            { key: "h.vet.manteaux.ponchos", label: "Ponchos" },
          ],
          { measures: HAUT },
        ),
        // capture : Chemises, T-shirts, Polos, T-shirts sans manches
        node(
          "h.vet.hauts",
          "Hauts et t-shirts",
          [
            ...leaves("h.vet.hauts", ["Chemises", "T-shirts", "Polos"]),
            { key: "h.vet.hauts.debardeurs", label: "T-shirts sans manches", measures: SANS_MANCHE },
          ],
          { measures: HAUT },
        ),
        // capture : Blazers, Pantalons de costume, Gilets de costume, Ensembles costume, Costumes de mariage, Autres
        {
          key: "h.vet.costumes",
          label: "Costumes et blazers",
          sizes: "homme_costume",
          measures: HAUT,
          children: [
            { key: "h.vet.costumes.blazers", label: "Blazers" },
            { key: "h.vet.costumes.pantalons_de_costume", label: "Pantalons de costume", sizes: "jeans", measures: BAS },
            { key: "h.vet.costumes.gilets_de_costume", label: "Gilets de costume", measures: SANS_MANCHE },
            { key: "h.vet.costumes.costumes", label: "Ensembles costume" },
            { key: "h.vet.costumes.costumes_de_mariage", label: "Costumes de mariage" },
            { key: "h.vet.costumes.autres", label: "Autres" },
          ],
        },
        // capture : Sweats, Pulls et pulls à capuche, Cardigans, Vestes, Autres
        node("h.vet.sweats", "Sweats et pulls", ["Sweats", "Pulls et pulls à capuche", "Cardigans", "Vestes", "Autres"], { measures: HAUT }),
        node("h.vet.pantalons", "Pantalons", ["Chinos", "Joggings", "Pantalons cargo", "Pantalons skinny", "Pantalons à jambes larges", "Pantalons habillés", "Autres pantalons"], {
          sizes: "jeans",
          measures: BAS,
        }),
        node("h.vet.shorts", "Shorts", ["Shorts cargo", "Shorts chino", "Shorts en jean", "Autres shorts"], { measures: SHORT }),
        node("h.vet.sous_vetements", "Sous-vêtements et chaussettes", ["Sous-vêtements", "Chaussettes", "Peignoirs", "Autres"]),
        node("h.vet.pyjamas", "Pyjamas", ["Ensembles pyjama", "Hauts de pyjama", "Bas de pyjama", "Pyjamas une pièce"]),
        // capture : Maillots de bain est une catégorie finale (pas de sous-niveau)
        { key: "h.vet.maillots", label: "Maillots de bain", measures: SHORT },
        node("h.vet.sport", "Vêtements de sport et accessoires", [
          "Hauts et t-shirts de sport",
          "Sweats de sport",
          "Pantalons de sport",
          "Shorts de sport",
          "Survêtements",
          "Vestes de sport",
          "Maillots de football",
          "Accessoires de sport",
          "Autres vêtements de sport",
        ]),
        // capture : catégories finales
        { key: "h.vet.tenues", label: "Vêtements spécialisés et costumes" },
        { key: "h.vet.autres", label: "Autres" },
      ],
    },
    // capture : liste des chaussures homme
    node(
      "h.chaussures",
      "Chaussures",
      [
        { key: "h.chaussures.mocassins", label: "Mocassins et chaussures bateau" },
        node("h.chaussures.bottes", "Bottes", ["Bottes Chelsea et sans lacets", "Bottines à lacets", "Bottes de travail", "Bottes de neige", "Bottes de pluie", "Autres bottes"]),
        ...leaves("h.chaussures", ["Mules et sabots", "Espadrilles"]),
        { key: "h.chaussures.tongs", label: "Claquettes et tongs" },
        ...leaves("h.chaussures", ["Chaussures habillées", "Sandales", "Chaussons et pantoufles"]),
        node("h.chaussures.chaussures_de_sport", "Chaussures de sport", ["Running", "Football", "Basket", "Randonnée", "Tennis", "Fitness", "Autres chaussures de sport"]),
        { key: "h.chaussures.baskets", label: "Baskets" },
        { key: "h.chaussures.autres_chaussures", label: "Autres chaussures" },
      ],
      { sizes: "chaussures_homme", measures: PIEDS },
    ),
    // capture : familles Sacs et sacoches, Chapeaux et casquettes, Soins
    node(
      "h.sacs",
      "Sacs et sacoches",
      ["Sacs à dos", "Sacoches et besaces", "Sacs banane", "Porte-documents", "Sacs de sport", "Sacs de voyage", "Trousses de toilette", "Portefeuilles", "Autres sacs"],
      { sizes: "taille_unique", measures: SAC },
    ),
    node("h.chapeaux", "Chapeaux et casquettes", ["Casquettes", "Bonnets", "Chapeaux", "Bobs", "Autres"], { sizes: "taille_unique" }),
    node(
      "h.accessoires",
      "Accessoires",
      ["Ceintures", "Cravates et nœuds papillon", "Écharpes", "Gants", "Montres", "Bijoux", "Lunettes de soleil", "Bretelles", "Autres accessoires"],
      { sizes: "taille_unique" },
    ),
    node("h.soins", "Soins", ["Parfums", "Soins du visage", "Soins du corps", "Soins des cheveux", "Rasage et barbe", "Autres"], { sizes: "taille_unique" }),
  ],
};

// ---------------------------------------------------------------- ENFANTS

const enfants = (prefix: "e.filles" | "e.garcons", label: string, extra: string[]): CatalogNode => ({
  key: prefix,
  label,
  sizes: "enfant_age",
  children: [
    ...leaves(prefix, ["Hauts et t-shirts", "Chemises", "Sweats et pulls", ...extra]).map((n) => ({ ...n, measures: HAUT })),
    ...leaves(prefix, ["Pantalons et jeans"], { measures: BAS }),
    ...leaves(prefix, ["Shorts"], { measures: SHORT }),
    ...leaves(prefix, ["Manteaux et vestes"], { measures: HAUT }),
    ...leaves(prefix, ["Maillots de bain", "Pyjamas", "Vêtements de sport", "Ensembles", "Déguisements"]),
    { key: `${prefix}.chaussures`, label: "Chaussures", sizes: "chaussures_enfant", measures: PIEDS },
    { key: `${prefix}.bebe`, label: "Vêtements bébé", sizes: "bebe_age" },
    { key: `${prefix}.accessoires`, label: "Accessoires", sizes: "taille_unique" },
    { key: `${prefix}.autres`, label: "Autres" },
  ],
});

const ENFANTS: CatalogNode = {
  key: "e",
  label: "Enfants",
  children: [enfants("e.filles", "Filles", ["Robes", "Jupes"]), enfants("e.garcons", "Garçons", [])],
};

// Robes et jupes enfant : mesures adaptées.
for (const n of ENFANTS.children![0].children!) {
  if (n.key === "e.filles.robes") n.measures = ROBE;
  if (n.key === "e.filles.jupes") n.measures = JUPE;
}

export const CATALOG: CatalogNode[] = [FEMMES, HOMMES, ENFANTS];

/**
 * Anciennes clés (versions précédentes du catalogue) → nouvelle clé.
 * Les articles déjà enregistrés avec une ancienne catégorie gardent ainsi
 * leurs tailles et leurs mesures.
 */
export const LEGACY_KEYS: Record<string, string> = {
  // Femmes
  "f.vet.manteaux.doudounes": "f.vet.manteaux.vestes.doudounes",
  "f.vet.manteaux.parkas": "f.vet.manteaux.manteaux.parkas",
  "f.vet.manteaux.trenchs": "f.vet.manteaux.manteaux.trenchs",
  "f.vet.manteaux.blousons": "f.vet.manteaux.vestes.blousons_aviateur",
  "f.vet.manteaux.vestes_en_jean": "f.vet.manteaux.vestes.vestes_en_jean",
  "f.vet.sweats.autres_sweats": "f.vet.sweats.autres_sweats_et_pulls",
  "f.vet.jeans.jeans_droits": "f.vet.jeans.jeans_droits",
  "f.chaussures.bottines": "f.chaussures.bottes.bottines",
  "f.chaussures.mocassins": "f.chaussures.mocassins_et_chaussures_bateau",
  "f.chaussures.chaussures_de_sport": "f.chaussures.sport",
  "f.chaussures.tongs": "f.chaussures.claquettes_et_tongs",
  // Hommes
  "h.vet.jeans.jeans_droits": "h.vet.jeans.jeans_coupe_droite",
  "h.vet.jeans.jeans_larges": "h.vet.jeans",
  "h.vet.jeans.autres_jeans": "h.vet.jeans",
  "h.vet.manteaux.doudounes": "h.vet.manteaux.vestes.doudounes",
  "h.vet.manteaux.parkas": "h.vet.manteaux.manteaux.parkas",
  "h.vet.manteaux.blousons": "h.vet.manteaux.vestes.blousons_aviateur",
  "h.vet.manteaux.vestes_en_jean": "h.vet.manteaux.vestes.vestes_en_jean",
  "h.vet.manteaux.coupe_vent": "h.vet.manteaux.vestes.vestes_coupe_vent",
  "h.vet.hauts.hauts_a_manches_longues": "h.vet.hauts.t_shirts",
  "h.vet.hauts.autres_hauts": "h.vet.hauts",
  "h.vet.sweats.sweats_a_capuche": "h.vet.sweats.pulls_et_pulls_a_capuche",
  "h.vet.sweats.pulls": "h.vet.sweats.pulls_et_pulls_a_capuche",
  "h.vet.sweats.pulls_col_roule": "h.vet.sweats.pulls_et_pulls_a_capuche",
  "h.vet.maillots.shorts_de_bain": "h.vet.maillots",
  "h.vet.maillots.slips_de_bain": "h.vet.maillots",
  "h.vet.maillots.boxers_de_bain": "h.vet.maillots",
  "h.vet.maillots.autres_maillots_de_bain": "h.vet.maillots",
  "h.chaussures.bottes": "h.chaussures.bottes",
  "h.accessoires.cravates_et_n_uds_papillon": "h.accessoires.cravates_et_noeuds_papillon",
  "h.accessoires.sacs": "h.sacs.autres_sacs",
  "h.accessoires.casquettes_et_chapeaux": "h.chapeaux",
  "h.accessoires.portefeuilles": "h.sacs.portefeuilles",
  // Enfants
  "e.filles.chemises": "e.filles.chemises",
};
