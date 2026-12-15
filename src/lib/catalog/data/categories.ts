/**
 * Arbre des catégories, comme sur Vinted (rayon > famille > catégorie > …).
 *
 * Fichier de DONNÉES : corriger un libellé ou ajouter une catégorie se fait
 * ici, sans toucher à la logique (src/lib/catalog/vinted.ts). La clé d'une
 * feuille est fabriquée depuis son libellé : si vous RENOMMEZ une catégorie
 * déjà utilisée, ajoutez l'ancienne clé dans LEGACY_KEYS (en bas) pour que
 * les articles existants la retrouvent.
 *
 * Source : menu « Catégorie » de la page Vendre de vinted.fr, relevé en entier
 * le 15/12/2026 (copie : fichiers du projet, vinted-catalogue/), libellés et
 * ordre compris. Règle : on n'invente aucun sous-niveau.
 * Enfants : le relevé existe mais n'est pas encore recopié ici (liste d'avant
 * gardée, à refaire).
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

// Chaussures de sport : même liste chez les femmes et les hommes, sauf le ski.
const SPORT_SHOES = (ski: string) => [
  "Chaussures de basket",
  "Chaussures d'escalade",
  "Chaussures de cyclisme",
  "Chaussures de danse",
  "Chaussures de foot",
  "Chaussures de golf",
  "Chaussures et bottes de randonnée",
  "Patins à glace",
  "Chaussures de foot en salle",
  "Chaussures de fitness",
  "Bottes de moto",
  "Patins à roulettes et rollers",
  "Chaussures de course",
  ski,
  "Bottes de snowboard",
  "Chaussures aquatiques",
  "Chaussures de tennis",
];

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
        {
          key: "f.vet.manteaux",
          label: "Manteaux et vestes",
          measures: HAUT,
          children: [
            { key: "f.vet.manteaux.capes_et_ponchos", label: "Capes et ponchos" },
            node("f.vet.manteaux.manteaux", "Manteaux", ["Duffle-coats", "Manteaux en fausse fourrure", "Pardessus et manteaux longs", "Parkas", "Cabans", "Imperméables", "Trenchs"]),
            { key: "f.vet.manteaux.gilets_sans_manches", label: "Vestes sans manches", measures: SANS_MANCHE },
            node("f.vet.manteaux.vestes", "Vestes", [
              "Perfectos et blousons de moto",
              "Blousons aviateur",
              "Vestes en jean",
              "Vestes militaires et utilitaires",
              "Vestes polaires",
              "Doudounes",
              "Vestes matelassées",
              "Vestes chemises",
              "Vestes de ski et snowboard",
              "Vestes coupe-vent",
            ]),
          ],
        },
        {
          key: "f.vet.sweats",
          label: "Sweats et sweats à capuche",
          measures: HAUT,
          children: [
            { key: "f.vet.sweats.sweats_a_capuche", label: "Sweats & sweats à capuche" },
            node("f.vet.sweats.sweats", "Sweats", ["Pulls col V", "Pulls col roulé", "Sweats longs", "Pulls d'hiver", "Sweats manche ¾", "Autres sweats"]),
            ...leaves("f.vet.sweats", ["Kimonos", "Cardigans", "Boléros", "Vestes", "Autres pull-overs & sweat-shirts"]),
          ],
        },
        node("f.vet.blazers", "Blazers et tailleurs", ["Blazers", "Ensembles tailleur/pantalon", "Jupes et robes tailleurs", "Tailleurs pièces séparées", "Autres ensembles & tailleurs"], {
          measures: HAUT,
        }),
        node(
          "f.vet.robes",
          "Robes",
          [
            ...leaves("f.vet.robes", ["Mini", "Midi", "Robes longues"]),
            node("f.vet.robes.pour_occasions", "Pour occasions", ["Fêtes et cocktails", "Robes de mariée", "Robes de bal de fin d'année", "Robes de soirée"]),
            ...leaves("f.vet.robes", ["Robes d'été", "Robes d'hiver", "Robes chics", "Robes casual", "Autres robes"]),
          ],
          { measures: ROBE },
        ),
        { key: "f.vet.jupes", label: "Jupes", measures: JUPE },
        { key: "f.vet.jupes_shorts", label: "Jupes-shorts", measures: SHORT },
        node("f.vet.hauts", "Hauts et t-shirts", ["Chemises", "Blouses", "Vestes", "T-shirts", "Débardeurs", "Tuniques", "Tops courts", "Bodies", "Autres hauts"], { measures: HAUT }),
        node("f.vet.jeans", "Jeans", ["Jeans boyfriend", "Jeans évasés", "Jeans taille haute", "Jeans skinny", "Jeans droits", "Autre"], { sizes: "jeans", measures: BAS }),
        node(
          "f.vet.pantalons",
          "Pantalons et leggings",
          ["Pantalons courts & chinos", "Pantalons à jambes larges", "Pantalons skinny", "Pantalons ajustés", "Pantalons droits", "Leggings", "Sarouels", "Autres pantalons"],
          { measures: BAS },
        ),
        node("f.vet.shorts", "Shorts", ["Shorts taille basse", "Shorts taille haute", "Short en jean", "Shorts cargo", "Autres shorts"], { measures: SHORT }),
        node("f.vet.combinaisons", "Combinaisons et combishorts", ["Combinaisons", "Combi Shorts", "Autres combinaisons & combishorts"], { measures: COMBI }),
        node("f.vet.maillots", "Maillots de bain", ["Une pièce", "Deux pièces", "Paréos et sarongs", "Autres"], { measures: MAILLOT }),
        {
          key: "f.vet.lingerie",
          label: "Lingerie et pyjamas",
          children: [
            { key: "f.vet.lingerie.soutiens_gorge", label: "Soutiens-gorge", sizes: "soutien_gorge" },
            ...leaves("f.vet.lingerie", ["Culottes", "Ensembles", "Gaines", "Pyjamas et tenues de nuit", "Peignoirs", "Collants", "Chaussettes", "Accessoires de lingerie", "Autres"]),
          ],
        },
        node("f.vet.maternite", "Maternité", [
          ...leaves("f.vet.maternite", [
            "Tops maternité",
            "Robes maternité",
            "Jupes maternité",
            "Pantalons maternité",
            "Shorts maternité",
            "Combinaisons & combi shorts maternité",
            "Pulls à capuche & pulls maternité",
            "Manteaux & vestes maternité",
            "Maillots & tenues de plage maternité",
          ]),
          node("f.vet.maternite.sous_vetements_maternite", "Sous-vêtements maternité", [
            "Sous-vêtements maternité",
            "Tenues de nuit maternité",
            "Soutiens-gorge grossesse & allaitement",
          ]),
          ...leaves("f.vet.maternite", ["Vêtements de sport"]),
        ]),
        node("f.vet.sport", "Vêtements de sport", [
          "Vêtements d'extérieur",
          "Survêtements",
          "Pantalons & leggings",
          "Shorts",
          "Robes",
          "Jupes",
          "Hauts & t-shirts",
          "Maillots",
          "Sweats et sweats à capuche",
        ].map((l) => ({ key: `f.vet.sport.${slug(l)}`, label: l }))
          .concat([
            node("f.vet.sport.accessoires_de_sports", "Accessoires de sports", ["Lunettes", "Gants", "Chapeaux", "Écharpes", "Bracelets"]),
            ...leaves("f.vet.sport", ["Brassières", "Autres"]),
          ])),
        { key: "f.vet.costumes", label: "Costumes et tenues particulières" },
        { key: "f.vet.autres", label: "Autres" },
      ],
    },
    node(
      "f.chaussures",
      "Chaussures",
      [
        ...leaves("f.chaussures", ["Ballerines", "Mocassins et chaussures bateau"]),
        node("f.chaussures.bottes", "Bottes", ["Bottines", "Bottes mi-hautes", "Bottes hautes", "Cuissardes", "Bottes de neige", "Bottes de pluie", "Bottes de travail"]),
        ...leaves("f.chaussures", [
          "Mules et sabots",
          "Espadrilles",
          "Claquettes et tongs",
          "Chaussures à talons",
          "Chaussures à lacets",
          "Babies et Mary-Jane",
          "Sandales",
          "Chaussons et pantoufles",
        ]),
        node("f.chaussures.chaussures_de_sport", "Chaussures de sport", SPORT_SHOES("Chaussures de ski")),
        ...leaves("f.chaussures", ["Baskets"]),
      ],
      { sizes: "chaussures_femme", measures: PIEDS },
    ),
    node(
      "f.sacs",
      "Sacs",
      [
        "Sacs à dos",
        "Sacs de plage",
        "Mallettes",
        "Sacs seau",
        "Sacs banane",
        "Pochettes",
        "Housses pour vêtements",
        "Sacs de sport",
        "Sacs à main",
        "Besaces",
        "Fourre-tout et sacs marins",
        "Sacs de voyage",
        "Trousses à maquillage",
        "Cartables et sacoches",
        "Sacs à bandoulière",
        "Sacs fourre-tout",
        "Porte-monnaie",
        "Wristlets",
      ],
      { sizes: "taille_unique", measures: SAC },
    ),
    node("f.chapeaux", "Chapeaux et casquettes", ["Cagoules", "Bonnets", "Casquettes", "Cache-oreilles", "Fascinators", "Chapeaux", "Bandeaux"], { sizes: "taille_unique" }),
    node(
      "f.beaute",
      "Beauté",
      [
        ...leaves("f.beaute", ["Maquillage", "Parfums", "Soins du visage"]),
        node("f.beaute.accessoires_de_beaute", "Accessoires de beauté", [
          "Accessoires soins capillaires",
          "Accessoires soins corporels",
          "Accessoires soins du visage",
          "Accessoires maquillage",
          "Accessoires soins des ongles",
        ]),
        ...leaves("f.beaute", ["Soin mains", "Manucure", "Soins du corps", "Soins cheveux", "Autres cosmétiques et accessoires"]),
      ],
      { sizes: "taille_unique" },
    ),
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
        node("h.vet.jeans", "Jeans", ["Jeans skinny", "Jeans slim", "Jeans coupe droite"], { sizes: "jeans", measures: BAS }),
        {
          key: "h.vet.manteaux",
          label: "Manteaux et vestes",
          measures: HAUT,
          children: [
            node("h.vet.manteaux.manteaux", "Manteaux", ["Duffle-coats", "Pardessus et manteaux longs", "Parkas", "Cabans", "Imperméables", "Trenchs"]),
            { key: "h.vet.manteaux.gilets_sans_manches", label: "Vestes sans manches", measures: SANS_MANCHE },
            node("h.vet.manteaux.vestes", "Vestes", [
              "Perfectos et blousons de moto",
              "Blousons aviateur",
              "Vestes en jean",
              "Vestes militaires et utilitaires",
              "Vestes polaires",
              "Vestes Harrington",
              "Doudounes",
              "Vestes matelassées",
              "Vestes chemises",
              "Vestes de ski et snowboard",
              "Vestes coupe-vent",
            ]),
            { key: "h.vet.manteaux.ponchos", label: "Ponchos" },
          ],
        },
        {
          key: "h.vet.hauts",
          label: "Hauts et t-shirts",
          measures: HAUT,
          children: [
            ...leaves("h.vet.hauts", ["Chemises", "T-shirts", "Polos"]),
            { key: "h.vet.hauts.debardeurs", label: "T-shirts sans manches", measures: SANS_MANCHE },
          ],
        },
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
        node("h.vet.sweats", "Sweats et pulls", ["Sweats", "Pulls et pulls à capuche", "Cardigans", "Vestes", "Autres"], { measures: HAUT }),
        node("h.vet.pantalons", "Pantalons", ["Chinos", "Jogging", "Pantalons skinny", "Pantalons à jambes larges", "Autres pantalons"], { sizes: "jeans", measures: BAS }),
        node("h.vet.shorts", "Shorts", ["Shorts cargo", "Shorts chino", "Shorts en jean", "Autres shorts"], { measures: SHORT }),
        node("h.vet.sous_vetements", "Sous-vêtements et chaussettes", ["Sous-vêtements", "Chaussettes", "Peignoirs", "Autres"]),
        node("h.vet.pyjamas", "Pyjamas", ["Pyjamas une-pièce", "Bas de pyjama", "Ensembles de pyjamas", "Hauts de pyjama"]),
        { key: "h.vet.maillots", label: "Maillots de bain", measures: SHORT },
        node("h.vet.sport", "Vêtements de sport et accessoires", [
          ...leaves("h.vet.sport", ["Vêtements d'extérieur", "Survêtements", "Pantalons", "Shorts", "Hauts et t-shirts", "Maillots", "Pulls & sweats"]),
          node("h.vet.sport.accessoires_de_sports", "Accessoires de sports", ["Lunettes", "Gants", "Chapeaux et casquettes", "Écharpes", "Bracelets"]),
          ...leaves("h.vet.sport", ["Autres"]),
        ]),
        { key: "h.vet.tenues", label: "Vêtements spécialisés et costumes" },
        { key: "h.vet.autres", label: "Autres" },
      ],
    },
    {
      key: "h.chaussures",
      label: "Chaussures",
      sizes: "chaussures_homme",
      measures: PIEDS,
      children: [
        { key: "h.chaussures.mocassins", label: "Mocassins et chaussures bateau" },
        node("h.chaussures.bottes", "Bottes", ["Bottines Chelsea et sans lacets", "Bottines à lacets", "Bottes de neige", "Bottes de pluie", "Bottes de travail"]),
        ...leaves("h.chaussures", ["Mules et sabots", "Espadrilles"]),
        { key: "h.chaussures.tongs", label: "Claquettes et tongs" },
        ...leaves("h.chaussures", ["Chaussures habillées", "Sandales", "Chaussons et pantoufles"]),
        node("h.chaussures.chaussures_de_sport", "Chaussures de sport", SPORT_SHOES("Bottes de ski")),
        { key: "h.chaussures.baskets", label: "Baskets" },
      ],
    },
    node(
      "h.sacs",
      "Sacs et sacoches",
      [
        "Sacs à dos",
        "Mallettes",
        "Sacs banane",
        "Housses pour vêtements",
        "Sacs de sport",
        "Fourre-tout et sacs marins",
        "Bagages et valises",
        "Cartables et sacoches",
        "Sacs à bandoulière",
        "Porte-monnaie",
      ],
      { sizes: "taille_unique", measures: SAC },
    ),
    node("h.chapeaux", "Chapeaux et casquettes", ["Cagoules", "Bonnets", "Casquettes", "Chapeaux"], { sizes: "taille_unique" }),
    node(
      "h.soins",
      "Soins",
      [
        ...leaves("h.soins", ["Soins visage"]),
        node("h.soins.accessoires", "Accessoires", ["Accessoires de rasage", "Accessoires de toilette", "Autres accessoires beauté"]),
        ...leaves("h.soins", ["Soins cheveux", "Soins du corps", "Soins mains et ongles", "Parfums", "Maquillage", "Coffrets", "Autres cosmétiques"]),
      ],
      { sizes: "taille_unique" },
    ),
  ],
};

// ---------------------------------------------------------------- ACCESSOIRES DE MODE
// Rayon à part chez Vinted (ni Femmes ni Hommes) : ceintures, bijoux, montres, lunettes…

const ACCESSOIRES: CatalogNode = node(
  "a",
  "Accessoires de mode",
  [
    ...leaves("a", ["Bandanas et foulards", "Ceintures", "Bretelles", "Gants", "Accessoires pour cheveux", "Mouchoirs"]),
    node("a.bijoux", "Bijoux", [
      "Bracelets de cheville",
      "Bijoux de corps",
      "Bracelets",
      "Broches",
      "Charms et pendentifs",
      "Boutons de manchette",
      "Boucles d'oreilles",
      "Ensembles de bijoux",
      "Colliers",
      "Bagues",
    ]),
    ...leaves("a", ["Porte-clés", "Pochettes de costume", "Écharpes et châles", "Lunettes de soleil", "Cravates et nœuds papillon", "Parapluies", "Montres"]),
  ],
  { sizes: "taille_unique" },
);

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
  children: [enfants("e.filles", "Vêtements pour filles", ["Robes", "Jupes"]), enfants("e.garcons", "Vêtements pour garçons", [])],
};

// Robes et jupes enfant : mesures adaptées.
for (const n of ENFANTS.children![0].children!) {
  if (n.key === "e.filles.robes") n.measures = ROBE;
  if (n.key === "e.filles.jupes") n.measures = JUPE;
}

export const CATALOG: CatalogNode[] = [FEMMES, HOMMES, ACCESSOIRES, ENFANTS];

/**
 * Anciennes clés (versions précédentes du catalogue) → nouvelle clé.
 * Les articles déjà enregistrés avec une ancienne catégorie gardent ainsi
 * leurs tailles et leurs mesures. Une clé absente d'ici et du catalogue
 * remonte d'elle-même à sa catégorie parente (voir currentKey).
 */
export const LEGACY_KEYS: Record<string, string> = {
  // Femmes
  "f.vet.manteaux.doudounes": "f.vet.manteaux.vestes",
  "f.vet.manteaux.parkas": "f.vet.manteaux.manteaux",
  "f.vet.manteaux.trenchs": "f.vet.manteaux.manteaux",
  "f.vet.manteaux.blousons": "f.vet.manteaux.vestes",
  "f.vet.manteaux.vestes_en_jean": "f.vet.manteaux.vestes",
  "f.vet.sweats.sweats": "f.vet.sweats.sweats",
  "f.vet.sweats.pulls": "f.vet.sweats.sweats",
  "f.vet.sweats.pulls_col_roule": "f.vet.sweats.sweats.pulls_col_roule",
  "f.vet.sweats.gilets": "f.vet.sweats.cardigans",
  "f.vet.sweats.autres_sweats": "f.vet.sweats.autres_pull_overs_sweat_shirts",
  "f.vet.blazers.tailleurs_pantalon": "f.vet.blazers.ensembles_tailleur_pantalon",
  "f.vet.blazers.tailleurs_jupe": "f.vet.blazers.jupes_et_robes_tailleurs",
  "f.vet.blazers.autres_ensembles": "f.vet.blazers.autres_ensembles_tailleurs",
  "f.vet.robes.longues": "f.vet.robes.robes_longues",
  "f.vet.robes.robes_de_soiree": "f.vet.robes.pour_occasions",
  "f.vet.robes.robes_d_ete": "f.vet.robes.robes_d_ete",
  "f.vet.robes.robes_en_jean": "f.vet.robes.autres_robes",
  "f.vet.hauts.hauts_a_manches_longues": "f.vet.hauts.t_shirts",
  "f.vet.hauts.polos": "f.vet.hauts.autres_hauts",
  "f.vet.jeans.jeans_slim": "f.vet.jeans.autre",
  "f.vet.jeans.jeans_flare": "f.vet.jeans.jeans_evases",
  "f.vet.jeans.jeans_mom": "f.vet.jeans.autre",
  "f.vet.jeans.jeans_larges": "f.vet.jeans.autre",
  "f.vet.jeans.jeans_boyfriend": "f.vet.jeans.jeans_boyfriend",
  "f.vet.jeans.autres_jeans": "f.vet.jeans.autre",
  "f.vet.pantalons.pantalons_larges": "f.vet.pantalons.pantalons_a_jambes_larges",
  "f.vet.pantalons.pantalons_chino": "f.vet.pantalons.pantalons_courts_chinos",
  "f.vet.pantalons.pantacourts": "f.vet.pantalons.pantalons_courts_chinos",
  "f.vet.pantalons.joggings": "f.vet.pantalons.autres_pantalons",
  "f.vet.shorts.shorts_en_jean": "f.vet.shorts.short_en_jean",
  "f.vet.shorts.bermudas": "f.vet.shorts.autres_shorts",
  "f.vet.combinaisons.combishorts": "f.vet.combinaisons.combi_shorts",
  "f.vet.combinaisons.salopettes": "f.vet.combinaisons.autres_combinaisons_combishorts",
  "f.vet.maillots.bikinis_et_tankinis": "f.vet.maillots.deux_pieces",
  "f.vet.maillots.pareos_et_couvre_maillots": "f.vet.maillots.pareos_et_sarongs",
  "f.vet.maillots.autres_maillots_de_bain": "f.vet.maillots.autres",
  "f.vet.lingerie.pyjamas": "f.vet.lingerie.pyjamas_et_tenues_de_nuit",
  "f.vet.lingerie.nuisettes": "f.vet.lingerie.pyjamas_et_tenues_de_nuit",
  "f.vet.sport.hauts_et_t_shirts_de_sport": "f.vet.sport.hauts_t_shirts",
  "f.vet.sport.leggings_de_sport": "f.vet.sport.pantalons_leggings",
  "f.vet.sport.shorts_de_sport": "f.vet.sport.shorts",
  "f.vet.sport.vestes_de_sport": "f.vet.sport.vetements_d_exterieur",
  "f.vet.sport.autres_vetements_de_sport": "f.vet.sport.autres",
  "f.sacs.sacs_bandouliere": "f.sacs.sacs_a_bandouliere",
  "f.sacs.cabas": "f.sacs.sacs_fourre_tout",
  "f.sacs.portefeuilles": "f.sacs.porte_monnaie",
  "f.accessoires.chapeaux_et_casquettes": "f.chapeaux",
  // « Accessoires » n'existe pas chez les femmes ni chez les hommes : c'est le rayon « Accessoires de mode ».
  "f.accessoires": "a",
  "h.accessoires": "a",
  // Hommes
  "h.vet.manteaux.doudounes": "h.vet.manteaux.vestes",
  "h.vet.manteaux.blousons": "h.vet.manteaux.vestes",
  "h.vet.manteaux.vestes_en_jean": "h.vet.manteaux.vestes",
  "h.vet.manteaux.coupe_vent": "h.vet.manteaux.vestes",
  "h.vet.manteaux.parkas": "h.vet.manteaux.manteaux",
  "h.vet.jeans.jeans_droits": "h.vet.jeans.jeans_coupe_droite",
  "h.vet.hauts.hauts_a_manches_longues": "h.vet.hauts.t_shirts",
  "h.vet.sweats.sweats_a_capuche": "h.vet.sweats.pulls_et_pulls_a_capuche",
  "h.vet.sweats.pulls": "h.vet.sweats.pulls_et_pulls_a_capuche",
  "h.vet.sweats.pulls_col_roule": "h.vet.sweats.pulls_et_pulls_a_capuche",
  "h.accessoires.sacs": "h.sacs",
  "h.accessoires.casquettes_et_chapeaux": "h.chapeaux",
  "h.accessoires.portefeuilles": "h.sacs",
};
