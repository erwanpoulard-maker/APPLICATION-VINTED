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
// Recopié de la page Vendre de Vinted le 15/12/2026 (vêtements filles et garçons).
// Les autres rayons Enfants de Vinted (jouets, puériculture…) ne sont pas repris : Vendia ne vend que des vêtements.

const ENFANTS: CatalogNode = {
  key: "e",
  label: "Enfants",
  children: [
    {
      key: "e.filles",
      label: "Vêtements pour filles",
      sizes: "enfant_age",
      children: [
        {
          key: "e.filles.bebe_filles",
          label: "Bébé filles", sizes: "bebe_age",
          children: [
            { key: "e.filles.bebe_filles.combinaisons", label: "Combinaisons" },
            { key: "e.filles.bebe_filles.bodies", label: "Bodies" },
            { key: "e.filles.bebe_filles.grenouilleres", label: "Grenouillères" },
            { key: "e.filles.bebe_filles.ensembles", label: "Ensembles" },
            { key: "e.filles.bebe_filles.autre", label: "Autre" },
          ],
        },
        {
          key: "e.filles.chaussures",
          label: "Chaussures", sizes: "chaussures_enfant", measures: PIEDS,
          children: [
            { key: "e.filles.chaussures.chaussures_bebe", label: "Chaussures bébé" },
            {
              key: "e.filles.chaussures.bottes",
              label: "Bottes",
              children: [
                { key: "e.filles.chaussures.bottes.bottines", label: "Bottines" },
                { key: "e.filles.chaussures.bottes.bottes_mi_hautes", label: "Bottes mi-hautes" },
                { key: "e.filles.chaussures.bottes.bottes_de_neige", label: "Bottes de neige" },
                { key: "e.filles.chaussures.bottes.bottes_de_pluie", label: "Bottes de pluie" },
              ],
            },
            { key: "e.filles.chaussures.mules_et_sabots", label: "Mules et sabots" },
            {
              key: "e.filles.chaussures.chaussures_plates",
              label: "Chaussures plates",
              children: [
                { key: "e.filles.chaussures.chaussures_plates.ballerines_babies_et_mary_jane", label: "Ballerines, babies et Mary-Jane" },
                { key: "e.filles.chaussures.chaussures_plates.espadrilles", label: "Espadrilles" },
                { key: "e.filles.chaussures.chaussures_plates.chaussures_a_lacets", label: "Chaussures à lacets" },
              ],
            },
            {
              key: "e.filles.chaussures.sandales_claquettes_et_tongs",
              label: "Sandales, claquettes et tongs",
              children: [
                { key: "e.filles.chaussures.sandales_claquettes_et_tongs.tongs", label: "Tongs" },
                { key: "e.filles.chaussures.sandales_claquettes_et_tongs.sandales", label: "Sandales" },
                { key: "e.filles.chaussures.sandales_claquettes_et_tongs.claquettes", label: "Claquettes" },
              ],
            },
            { key: "e.filles.chaussures.chaussures_habillees", label: "Chaussures habillées" },
            { key: "e.filles.chaussures.chaussures_a_talons", label: "Chaussures à talons" },
            { key: "e.filles.chaussures.chaussons_et_pantoufles", label: "Chaussons et pantoufles" },
            {
              key: "e.filles.chaussures.chaussures_de_sport",
              label: "Chaussures de sport",
              children: [
                { key: "e.filles.chaussures.chaussures_de_sport.chaussures_de_basket", label: "Chaussures de basket" },
                { key: "e.filles.chaussures.chaussures_de_sport.chaussures_de_danse", label: "Chaussures de danse" },
                { key: "e.filles.chaussures.chaussures_de_sport.chaussures_de_foot", label: "Chaussures de foot" },
                { key: "e.filles.chaussures.chaussures_de_sport.chaussures_et_bottes_de_randonnee", label: "Chaussures et bottes de randonnée" },
                { key: "e.filles.chaussures.chaussures_de_sport.patins_a_glace", label: "Patins à glace" },
                { key: "e.filles.chaussures.chaussures_de_sport.patins_a_roulettes_et_rollers", label: "Patins à roulettes et rollers" },
                { key: "e.filles.chaussures.chaussures_de_sport.chaussures_de_course", label: "Chaussures de course" },
                { key: "e.filles.chaussures.chaussures_de_sport.chaussures_de_ski", label: "Chaussures de ski" },
                { key: "e.filles.chaussures.chaussures_de_sport.bottes_de_snowboard", label: "Bottes de snowboard" },
                { key: "e.filles.chaussures.chaussures_de_sport.chaussures_aquatiques", label: "Chaussures aquatiques" },
              ],
            },
            {
              key: "e.filles.chaussures.baskets",
              label: "Baskets",
              children: [
                { key: "e.filles.chaussures.baskets.baskets_a_scratch", label: "Baskets à scratch" },
                { key: "e.filles.chaussures.baskets.baskets_a_lacets", label: "Baskets à lacets" },
                { key: "e.filles.chaussures.baskets.baskets_sans_lacets", label: "Baskets sans lacets" },
              ],
            },
          ],
        },
        {
          key: "e.filles.vetements_d_exterieur",
          label: "Vêtements d'extérieur", measures: HAUT,
          children: [
            {
              key: "e.filles.vetements_d_exterieur.manteaux",
              label: "Manteaux",
              children: [
                { key: "e.filles.vetements_d_exterieur.manteaux.duffle_coats", label: "Duffle-coats" },
                { key: "e.filles.vetements_d_exterieur.manteaux.parkas", label: "Parkas" },
                { key: "e.filles.vetements_d_exterieur.manteaux.cabans", label: "Cabans" },
                { key: "e.filles.vetements_d_exterieur.manteaux.trenchs", label: "Trenchs" },
              ],
            },
            { key: "e.filles.vetements_d_exterieur.vestes_sans_manches", label: "Vestes sans manches" },
            {
              key: "e.filles.vetements_d_exterieur.vestes",
              label: "Vestes",
              children: [
                { key: "e.filles.vetements_d_exterieur.vestes.blazers", label: "Blazers" },
                { key: "e.filles.vetements_d_exterieur.vestes.blousons_aviateur", label: "Blousons aviateur" },
                { key: "e.filles.vetements_d_exterieur.vestes.vestes_en_jean", label: "Vestes en jean" },
                { key: "e.filles.vetements_d_exterieur.vestes.vestes_polaires", label: "Vestes polaires" },
                { key: "e.filles.vetements_d_exterieur.vestes.doudounes", label: "Doudounes" },
                { key: "e.filles.vetements_d_exterieur.vestes.vestes_coupe_vent", label: "Vestes coupe-vent" },
              ],
            },
            {
              key: "e.filles.vetements_d_exterieur.vetements_de_pluie",
              label: "Vêtements de pluie",
              children: [
                { key: "e.filles.vetements_d_exterieur.vetements_de_pluie.ponchos", label: "Ponchos" },
                { key: "e.filles.vetements_d_exterieur.vetements_de_pluie.combinaisons_de_pluie", label: "Combinaisons de pluie" },
                { key: "e.filles.vetements_d_exterieur.vetements_de_pluie.pantalons_de_pluie", label: "Pantalons de pluie" },
                { key: "e.filles.vetements_d_exterieur.vetements_de_pluie.impermeables", label: "Imperméables" },
              ],
            },
            {
              key: "e.filles.vetements_d_exterieur.vetements_de_ski",
              label: "Vêtements de ski",
              children: [
                { key: "e.filles.vetements_d_exterieur.vetements_de_ski.manteaux_et_vestes_de_ski", label: "Manteaux et vestes de ski" },
                { key: "e.filles.vetements_d_exterieur.vetements_de_ski.combinaisons_de_ski", label: "Combinaisons de ski" },
                { key: "e.filles.vetements_d_exterieur.vetements_de_ski.pantalons_de_ski", label: "Pantalons de ski" },
              ],
            },
          ],
        },
        {
          key: "e.filles.pulls_sweats",
          label: "Pulls & sweats", measures: HAUT,
          children: [
            { key: "e.filles.pulls_sweats.pulls", label: "Pulls" },
            { key: "e.filles.pulls_sweats.pulls_col_v", label: "Pulls col V" },
            { key: "e.filles.pulls_sweats.pulls_a_col_roule", label: "Pulls à col roulé" },
            { key: "e.filles.pulls_sweats.gilets_zippes", label: "Gilets zippés" },
            { key: "e.filles.pulls_sweats.boleros", label: "Boléros" },
            { key: "e.filles.pulls_sweats.gilets", label: "Gilets" },
            { key: "e.filles.pulls_sweats.pulls_a_capuche_sweatshirts", label: "Pulls à capuche & sweatshirts" },
            { key: "e.filles.pulls_sweats.autre", label: "Autre" },
          ],
        },
        {
          key: "e.filles.chemises_et_t_shirts",
          label: "Chemises et t-shirts", measures: HAUT,
          children: [
            { key: "e.filles.chemises_et_t_shirts.t_shirts", label: "T-shirts" },
            { key: "e.filles.chemises_et_t_shirts.polos", label: "Polos" },
            { key: "e.filles.chemises_et_t_shirts.chemises", label: "Chemises" },
            { key: "e.filles.chemises_et_t_shirts.chemises_manches_courtes", label: "Chemises manches courtes" },
            { key: "e.filles.chemises_et_t_shirts.chemises_manches_longues", label: "Chemises manches longues" },
            { key: "e.filles.chemises_et_t_shirts.chemises_sans_manches", label: "Chemises sans manches" },
            { key: "e.filles.chemises_et_t_shirts.tuniques", label: "Tuniques" },
            { key: "e.filles.chemises_et_t_shirts.autre", label: "Autre" },
          ],
        },
        { key: "e.filles.robes", label: "Robes", measures: ROBE },
        { key: "e.filles.jupes", label: "Jupes", measures: JUPE },
        {
          key: "e.filles.pantalons_et_shorts",
          label: "Pantalons et shorts", measures: BAS,
          children: [
            { key: "e.filles.pantalons_et_shorts.jeans", label: "Jeans" },
            { key: "e.filles.pantalons_et_shorts.jeans_slim", label: "Jeans slim" },
            { key: "e.filles.pantalons_et_shorts.pantalons_pattes_d_elephant", label: "Pantalons pattes d'éléphant" },
            { key: "e.filles.pantalons_et_shorts.leggings", label: "Leggings" },
            { key: "e.filles.pantalons_et_shorts.salopettes", label: "Salopettes" },
            { key: "e.filles.pantalons_et_shorts.sarouels", label: "Sarouels" },
            { key: "e.filles.pantalons_et_shorts.shorts_et_pantacourts", label: "Shorts et pantacourts", measures: SHORT },
            { key: "e.filles.pantalons_et_shorts.autres", label: "Autres" },
          ],
        },
        { key: "e.filles.sacs_et_sacs_a_dos", label: "Sacs et sacs à dos", sizes: "taille_unique", measures: SAC },
        { key: "e.filles.chapeaux_et_casquettes", label: "Chapeaux et casquettes", sizes: "taille_unique" },
        { key: "e.filles.porte_monnaie", label: "Porte-monnaie", sizes: "taille_unique" },
        {
          key: "e.filles.equipements_de_natation",
          label: "Équipements de natation", measures: MAILLOT,
          children: [
            { key: "e.filles.equipements_de_natation.maillot_de_bain_1_piece", label: "Maillot de bain 1 pièce" },
            { key: "e.filles.equipements_de_natation.maillot_de_bain_2_pieces", label: "Maillot de bain 2 pièces" },
            { key: "e.filles.equipements_de_natation.peignoirs", label: "Peignoirs" },
          ],
        },
        {
          key: "e.filles.sous_vetements",
          label: "Sous-vêtements",
          children: [
            { key: "e.filles.sous_vetements.chaussettes", label: "Chaussettes" },
            { key: "e.filles.sous_vetements.collants", label: "Collants" },
            { key: "e.filles.sous_vetements.culottes", label: "Culottes" },
            { key: "e.filles.sous_vetements.autre", label: "Autre" },
          ],
        },
        {
          key: "e.filles.pyjamas_et_chemises_de_nuit",
          label: "Pyjamas et chemises de nuit",
          children: [
            { key: "e.filles.pyjamas_et_chemises_de_nuit.pyjamas_une_piece", label: "Pyjamas une pièce" },
            { key: "e.filles.pyjamas_et_chemises_de_nuit.pyjamas_deux_pieces", label: "Pyjamas deux pièces" },
            { key: "e.filles.pyjamas_et_chemises_de_nuit.chemises_de_nuit", label: "Chemises de nuit" },
          ],
        },
        { key: "e.filles.vetements_de_sport", label: "Vêtements de sport" },
        { key: "e.filles.lots_de_vetements", label: "Lots de vêtements" },
        { key: "e.filles.jumeaux_et_plus", label: "Jumeaux et plus" },
        { key: "e.filles.deguisements", label: "Déguisements" },
        { key: "e.filles.tenues_de_soiree", label: "Tenues de soirée" },
        { key: "e.filles.autres", label: "Autres" },
      ],
    },
    {
      key: "e.garcons",
      label: "Vêtements pour garçons",
      sizes: "enfant_age",
      children: [
        {
          key: "e.garcons.bebe_garcons",
          label: "Bébé garçons", sizes: "bebe_age",
          children: [
            { key: "e.garcons.bebe_garcons.combinaisons", label: "Combinaisons" },
            { key: "e.garcons.bebe_garcons.bodies", label: "Bodies" },
            { key: "e.garcons.bebe_garcons.grenouilleres", label: "Grenouillères" },
            { key: "e.garcons.bebe_garcons.ensembles", label: "Ensembles" },
            { key: "e.garcons.bebe_garcons.autre", label: "Autre" },
          ],
        },
        {
          key: "e.garcons.chaussures",
          label: "Chaussures", sizes: "chaussures_enfant", measures: PIEDS,
          children: [
            { key: "e.garcons.chaussures.chaussures_bebe", label: "Chaussures bébé" },
            { key: "e.garcons.chaussures.mocassins_et_chaussures_bateau", label: "Mocassins et chaussures bateau" },
            {
              key: "e.garcons.chaussures.bottes",
              label: "Bottes",
              children: [
                { key: "e.garcons.chaussures.bottes.bottines", label: "Bottines" },
                { key: "e.garcons.chaussures.bottes.bottes_mi_hautes", label: "Bottes mi-hautes" },
                { key: "e.garcons.chaussures.bottes.bottes_de_neige", label: "Bottes de neige" },
                { key: "e.garcons.chaussures.bottes.bottes_de_pluie", label: "Bottes de pluie" },
              ],
            },
            { key: "e.garcons.chaussures.espadrilles", label: "Espadrilles" },
            {
              key: "e.garcons.chaussures.sandales_claquettes_et_tongs",
              label: "Sandales, claquettes et tongs",
              children: [
                { key: "e.garcons.chaussures.sandales_claquettes_et_tongs.mules_et_sabots", label: "Mules et sabots" },
                { key: "e.garcons.chaussures.sandales_claquettes_et_tongs.tongs", label: "Tongs" },
                { key: "e.garcons.chaussures.sandales_claquettes_et_tongs.sandales", label: "Sandales" },
                { key: "e.garcons.chaussures.sandales_claquettes_et_tongs.claquettes", label: "Claquettes" },
              ],
            },
            { key: "e.garcons.chaussures.chaussures_habillees", label: "Chaussures habillées" },
            { key: "e.garcons.chaussures.chaussons_et_pantoufles", label: "Chaussons et pantoufles" },
            {
              key: "e.garcons.chaussures.chaussures_de_sport",
              label: "Chaussures de sport",
              children: [
                { key: "e.garcons.chaussures.chaussures_de_sport.chaussures_de_basket", label: "Chaussures de basket" },
                { key: "e.garcons.chaussures.chaussures_de_sport.chaussures_de_danse", label: "Chaussures de danse" },
                { key: "e.garcons.chaussures.chaussures_de_sport.chaussures_de_foot", label: "Chaussures de foot" },
                { key: "e.garcons.chaussures.chaussures_de_sport.chaussures_et_bottes_de_randonnee", label: "Chaussures et bottes de randonnée" },
                { key: "e.garcons.chaussures.chaussures_de_sport.patins_a_glace", label: "Patins à glace" },
                { key: "e.garcons.chaussures.chaussures_de_sport.patins_a_roulettes_et_rollers", label: "Patins à roulettes et rollers" },
                { key: "e.garcons.chaussures.chaussures_de_sport.chaussures_de_course", label: "Chaussures de course" },
                { key: "e.garcons.chaussures.chaussures_de_sport.chaussures_de_ski", label: "Chaussures de ski" },
                { key: "e.garcons.chaussures.chaussures_de_sport.bottes_de_snowboard", label: "Bottes de snowboard" },
                { key: "e.garcons.chaussures.chaussures_de_sport.chaussures_aquatiques", label: "Chaussures aquatiques" },
              ],
            },
            {
              key: "e.garcons.chaussures.baskets",
              label: "Baskets",
              children: [
                { key: "e.garcons.chaussures.baskets.baskets_a_scratch", label: "Baskets à scratch" },
                { key: "e.garcons.chaussures.baskets.baskets_a_lacets", label: "Baskets à lacets" },
                { key: "e.garcons.chaussures.baskets.baskets_sans_lacets", label: "Baskets sans lacets" },
              ],
            },
          ],
        },
        {
          key: "e.garcons.vetements_d_exterieur",
          label: "Vêtements d'extérieur", measures: HAUT,
          children: [
            {
              key: "e.garcons.vetements_d_exterieur.manteaux",
              label: "Manteaux",
              children: [
                { key: "e.garcons.vetements_d_exterieur.manteaux.duffle_coats", label: "Duffle-coats" },
                { key: "e.garcons.vetements_d_exterieur.manteaux.parkas", label: "Parkas" },
                { key: "e.garcons.vetements_d_exterieur.manteaux.cabans", label: "Cabans" },
                { key: "e.garcons.vetements_d_exterieur.manteaux.trenchs", label: "Trenchs" },
              ],
            },
            { key: "e.garcons.vetements_d_exterieur.vestes_sans_manches", label: "Vestes sans manches" },
            {
              key: "e.garcons.vetements_d_exterieur.vestes",
              label: "Vestes",
              children: [
                { key: "e.garcons.vetements_d_exterieur.vestes.blazers", label: "Blazers" },
                { key: "e.garcons.vetements_d_exterieur.vestes.blousons_aviateur", label: "Blousons aviateur" },
                { key: "e.garcons.vetements_d_exterieur.vestes.vestes_en_jean", label: "Vestes en jean" },
                { key: "e.garcons.vetements_d_exterieur.vestes.vestes_polaires", label: "Vestes polaires" },
                { key: "e.garcons.vetements_d_exterieur.vestes.doudounes", label: "Doudounes" },
                { key: "e.garcons.vetements_d_exterieur.vestes.vestes_coupe_vent", label: "Vestes coupe-vent" },
              ],
            },
            {
              key: "e.garcons.vetements_d_exterieur.vetements_de_pluie",
              label: "Vêtements de pluie",
              children: [
                { key: "e.garcons.vetements_d_exterieur.vetements_de_pluie.ponchos", label: "Ponchos" },
                { key: "e.garcons.vetements_d_exterieur.vetements_de_pluie.combinaisons_de_pluie", label: "Combinaisons de pluie" },
                { key: "e.garcons.vetements_d_exterieur.vetements_de_pluie.pantalons_de_pluie", label: "Pantalons de pluie" },
                { key: "e.garcons.vetements_d_exterieur.vetements_de_pluie.impermeables", label: "Imperméables" },
              ],
            },
            {
              key: "e.garcons.vetements_d_exterieur.vetements_de_ski",
              label: "Vêtements de ski",
              children: [
                { key: "e.garcons.vetements_d_exterieur.vetements_de_ski.manteaux_et_vestes_de_ski", label: "Manteaux et vestes de ski" },
                { key: "e.garcons.vetements_d_exterieur.vetements_de_ski.combinaisons_de_ski", label: "Combinaisons de ski" },
                { key: "e.garcons.vetements_d_exterieur.vetements_de_ski.pantalons_de_ski", label: "Pantalons de ski" },
              ],
            },
          ],
        },
        {
          key: "e.garcons.pulls_sweats",
          label: "Pulls & sweats", measures: HAUT,
          children: [
            { key: "e.garcons.pulls_sweats.pulls", label: "Pulls" },
            { key: "e.garcons.pulls_sweats.pulls_col_v", label: "Pulls col V" },
            { key: "e.garcons.pulls_sweats.pulls_a_col_roule", label: "Pulls à col roulé" },
            { key: "e.garcons.pulls_sweats.gilets_zippes", label: "Gilets zippés" },
            { key: "e.garcons.pulls_sweats.pulls_a_capuche_et_sweatshirts", label: "Pulls à capuche et sweatshirts" },
            { key: "e.garcons.pulls_sweats.gilets", label: "Gilets" },
            { key: "e.garcons.pulls_sweats.autre", label: "Autre" },
          ],
        },
        {
          key: "e.garcons.chemises_et_t_shirts",
          label: "Chemises et t-shirts", measures: HAUT,
          children: [
            { key: "e.garcons.chemises_et_t_shirts.t_shirts", label: "T-shirts" },
            { key: "e.garcons.chemises_et_t_shirts.polos", label: "Polos" },
            { key: "e.garcons.chemises_et_t_shirts.chemises", label: "Chemises" },
            { key: "e.garcons.chemises_et_t_shirts.chemises_manches_courtes", label: "Chemises manches courtes" },
            { key: "e.garcons.chemises_et_t_shirts.chemises_manches_longues", label: "Chemises manches longues" },
            { key: "e.garcons.chemises_et_t_shirts.chemises_sans_manches", label: "Chemises sans manches" },
            { key: "e.garcons.chemises_et_t_shirts.autre", label: "Autre" },
          ],
        },
        {
          key: "e.garcons.pantalons_et_shorts",
          label: "Pantalons et shorts", measures: BAS,
          children: [
            { key: "e.garcons.pantalons_et_shorts.jeans", label: "Jeans" },
            { key: "e.garcons.pantalons_et_shorts.jeans_slim", label: "Jeans slim" },
            { key: "e.garcons.pantalons_et_shorts.pantalons_pattes_d_elephant", label: "Pantalons pattes d'éléphant" },
            { key: "e.garcons.pantalons_et_shorts.leggings", label: "Leggings" },
            { key: "e.garcons.pantalons_et_shorts.salopettes", label: "Salopettes" },
            { key: "e.garcons.pantalons_et_shorts.shorts_et_pantacourts", label: "Shorts et pantacourts", measures: SHORT },
            { key: "e.garcons.pantalons_et_shorts.sarouels", label: "Sarouels" },
            { key: "e.garcons.pantalons_et_shorts.autres", label: "Autres" },
          ],
        },
        { key: "e.garcons.sacs_et_sacs_a_dos", label: "Sacs et sacs à dos", sizes: "taille_unique", measures: SAC },
        { key: "e.garcons.chapeaux_et_casquettes", label: "Chapeaux et casquettes", sizes: "taille_unique" },
        { key: "e.garcons.porte_monnaie", label: "Porte-monnaie", sizes: "taille_unique" },
        {
          key: "e.garcons.equipements_de_natation",
          label: "Équipements de natation", measures: MAILLOT,
          children: [
            { key: "e.garcons.equipements_de_natation.maillots_de_bain", label: "Maillots de bain" },
            { key: "e.garcons.equipements_de_natation.peignoirs", label: "Peignoirs" },
          ],
        },
        {
          key: "e.garcons.sous_vetements",
          label: "Sous-vêtements",
          children: [
            { key: "e.garcons.sous_vetements.chaussettes", label: "Chaussettes" },
            { key: "e.garcons.sous_vetements.collants", label: "Collants" },
            { key: "e.garcons.sous_vetements.culottes", label: "Culottes" },
            { key: "e.garcons.sous_vetements.autre", label: "Autre" },
          ],
        },
        {
          key: "e.garcons.pyjamas",
          label: "Pyjamas",
          children: [
            { key: "e.garcons.pyjamas.pyjamas_une_piece", label: "Pyjamas une pièce" },
            { key: "e.garcons.pyjamas.pyjamas_deux_pieces", label: "Pyjamas deux pièces" },
          ],
        },
        { key: "e.garcons.vetements_de_sport", label: "Vêtements de sport" },
        { key: "e.garcons.lots_de_vetements", label: "Lots de vêtements" },
        { key: "e.garcons.jumeaux_et_plus", label: "Jumeaux et plus" },
        { key: "e.garcons.deguisements", label: "Déguisements" },
        { key: "e.garcons.tenues_de_soiree", label: "Tenues de soirée" },
        { key: "e.garcons.autres", label: "Autres" },
      ],
    },
  ],
};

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
  // Enfants : ancienne liste simplifiée → arbre réel de Vinted.
  "e.filles.hauts_et_t_shirts": "e.filles.chemises_et_t_shirts.t_shirts",
  "e.filles.chemises": "e.filles.chemises_et_t_shirts.chemises",
  "e.filles.sweats_et_pulls": "e.filles.pulls_sweats",
  "e.filles.pantalons_et_jeans": "e.filles.pantalons_et_shorts",
  "e.filles.shorts": "e.filles.pantalons_et_shorts.shorts_et_pantacourts",
  "e.filles.manteaux_et_vestes": "e.filles.vetements_d_exterieur",
  "e.filles.maillots_de_bain": "e.filles.equipements_de_natation",
  "e.filles.pyjamas": "e.filles.pyjamas_et_chemises_de_nuit",
  "e.filles.ensembles": "e.filles.autres",
  "e.filles.bebe": "e.filles.bebe_filles",
  "e.filles.accessoires": "e.filles.autres",
  "e.garcons.hauts_et_t_shirts": "e.garcons.chemises_et_t_shirts.t_shirts",
  "e.garcons.chemises": "e.garcons.chemises_et_t_shirts.chemises",
  "e.garcons.sweats_et_pulls": "e.garcons.pulls_sweats",
  "e.garcons.pantalons_et_jeans": "e.garcons.pantalons_et_shorts",
  "e.garcons.shorts": "e.garcons.pantalons_et_shorts.shorts_et_pantacourts",
  "e.garcons.manteaux_et_vestes": "e.garcons.vetements_d_exterieur",
  "e.garcons.maillots_de_bain": "e.garcons.equipements_de_natation.maillots_de_bain",
  "e.garcons.ensembles": "e.garcons.autres",
  "e.garcons.bebe": "e.garcons.bebe_garcons",
  "e.garcons.accessoires": "e.garcons.autres",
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
