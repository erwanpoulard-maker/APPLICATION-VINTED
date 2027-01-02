import { splitColors, vintedColor } from "@/lib/catalog/attributes";
import { resolveCategory } from "@/lib/catalog/vinted";

/**
 * Mots-clés en bas d'annonce, en six langues (Vinted montre les annonces à l'étranger).
 * Écrits par règles, sans IA : uniquement ce que la fiche dit déjà de l'article.
 * Vinted interdit de citer une marque sans rapport : seule celle de la fiche est reprise.
 */

type Langs = readonly [fr: string, en: string, de: string, es: string, it: string, pt: string];
type Entry = readonly [RegExp, Langs];

/** Comparaison sans accents ni majuscules. */
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’`]/g, "'")
    .toLowerCase();

/** Type d'article : du plus précis au plus général. Le mot placé le plus tôt dans le titre gagne. */
const TYPES: Entry[] = [
  [/\b(?:veste|blouson) en (?:jean|denim)|\bvestes? en jean/, ["veste en jean", "denim jacket", "jeansjacke", "chaqueta vaquera", "giacca di jeans", "casaco de ganga"]],
  [/\bshorts? en (?:jean|denim)/, ["short en jean", "denim shorts", "jeansshorts", "shorts vaqueros", "shorts di jeans", "calções de ganga"]],
  [/\bjupes? en (?:jean|denim)/, ["jupe en jean", "denim skirt", "jeansrock", "falda vaquera", "gonna di jeans", "saia de ganga"]],
  [/\bchemises? en (?:jean|denim)/, ["chemise en jean", "denim shirt", "jeanshemd", "camisa vaquera", "camicia di jeans", "camisa de ganga"]],
  [/\bmaillots? de bain\b/, ["maillot de bain", "swimwear", "bademode", "bañador", "costume da bagno", "fato de banho"]],
  [/\bsweats?\b.*\bcapuche|\bpulls? a capuche|\bhoodie/, ["sweat à capuche", "hoodie", "kapuzenpullover", "sudadera con capucha", "felpa con cappuccio", "sweatshirt com capuz"]],
  [/\b(?:vestes?|gilets?|doudounes?) sans manches/, ["veste sans manches", "gilet", "weste", "chaleco", "gilet smanicato", "colete"]],
  [/\bjeans?\b/, ["jean", "jeans", "jeans", "vaqueros", "jeans", "calças de ganga"]],
  [/\bt-? ?shirts?\b/, ["t-shirt", "t-shirt", "t-shirt", "camiseta", "maglietta", "t-shirt"]],
  [/\bpolos?\b/, ["polo", "polo shirt", "poloshirt", "polo", "polo", "polo"]],
  [/\bdebardeurs?\b/, ["débardeur", "tank top", "tanktop", "camiseta de tirantes", "canottiera", "top de alças"]],
  [/\b(?:sweats?|sweatshirts?)\b/, ["sweat", "sweatshirt", "sweatshirt", "sudadera", "felpa", "sweatshirt"]],
  [/\bcardigans?\b/, ["cardigan", "cardigan", "strickjacke", "cárdigan", "cardigan", "casaco de malha"]],
  [/\bgilets?\b/, ["gilet", "cardigan", "strickjacke", "cárdigan", "cardigan", "casaco de malha"]],
  [/\bpulls?\b/, ["pull", "sweater", "pullover", "jersey", "maglione", "camisola"]],
  [/\bchemisiers?\b|\bblouses?\b/, ["blouse", "blouse", "bluse", "blusa", "blusa", "blusa"]],
  [/\bchemises?\b/, ["chemise", "shirt", "hemd", "camisa", "camicia", "camisa"]],
  [/\bdoudounes?\b/, ["doudoune", "puffer jacket", "daunenjacke", "plumífero", "piumino", "casaco acolchoado"]],
  [/\bparkas?\b/, ["parka", "parka", "parka", "parka", "parka", "parka"]],
  [/\btrenchs?\b/, ["trench", "trench coat", "trenchcoat", "gabardina", "trench", "gabardina"]],
  [/\bblazers?\b/, ["blazer", "blazer", "blazer", "blazer", "blazer", "blazer"]],
  [/\bmanteaux?\b/, ["manteau", "coat", "mantel", "abrigo", "cappotto", "casaco comprido"]],
  [/\b(?:vestes?|blousons?)\b/, ["veste", "jacket", "jacke", "chaqueta", "giacca", "casaco"]],
  [/\bcombinaisons?\b/, ["combinaison", "jumpsuit", "jumpsuit", "mono", "tuta intera", "macacão"]],
  [/\bsalopettes?\b/, ["salopette", "dungarees", "latzhose", "peto", "salopette", "jardineiras"]],
  [/\bleggings?\b/, ["legging", "leggings", "leggings", "leggings", "leggings", "leggings"]],
  [/\b(?:joggings?|survetements?)\b/, ["jogging", "joggers", "jogginghose", "pantalón de chándal", "pantaloni della tuta", "calças de fato de treino"]],
  [/\b(?:bermudas?|shorts?)\b/, ["short", "shorts", "shorts", "pantalones cortos", "pantaloncini", "calções"]],
  [/\b(?:pantalons?|chinos?)\b/, ["pantalon", "trousers", "hose", "pantalón", "pantaloni", "calças"]],
  [/\brobes?\b/, ["robe", "dress", "kleid", "vestido", "vestito", "vestido"]],
  [/\bjupes?\b/, ["jupe", "skirt", "rock", "falda", "gonna", "saia"]],
  [/\b(?:baskets?|sneakers?)\b/, ["baskets", "sneakers", "sneaker", "zapatillas", "sneakers", "sapatilhas"]],
  [/\b(?:bottines?|bottes?)\b/, ["bottes", "boots", "stiefel", "botas", "stivali", "botas"]],
  [/\bchaussures?\b/, ["chaussures", "shoes", "schuhe", "zapatos", "scarpe", "sapatos"]],
  [/\bcasquettes?\b/, ["casquette", "cap", "cap", "gorra", "cappellino", "boné"]],
  [/\bbonnets?\b/, ["bonnet", "beanie", "mütze", "gorro", "berretto", "gorro"]],
  [/\b(?:echarpes?|foulards?)\b/, ["écharpe", "scarf", "schal", "bufanda", "sciarpa", "cachecol"]],
  [/\bceintures?\b/, ["ceinture", "belt", "gürtel", "cinturón", "cintura", "cinto"]],
  [/\bsacs? a dos\b/, ["sac à dos", "backpack", "rucksack", "mochila", "zaino", "mochila"]],
  [/\bsacs?\b/, ["sac", "bag", "tasche", "bolso", "borsa", "mala"]],
];

/** Coupes et détails : tous ceux écrits dans le titre, la phrase de présentation ou la catégorie. */
const DETAILS: Entry[] = [
  [/\b(?:coupe droite|jeans? droits?|pantalons? droits?|straight)\b/, ["coupe droite, droit", "straight fit", "gerade", "recto", "dritto", "reto"]],
  [/\bslim\b/, ["slim", "slim fit", "slim fit", "slim fit", "slim fit", "slim fit"]],
  [/\bskinny\b/, ["skinny", "skinny", "skinny", "pitillo", "skinny", "skinny"]],
  [/\b(?:evasee?s?|bootcut|flare|pattes? d'elephant)\b/, ["évasé", "bootcut", "schlaghose", "acampanado", "a zampa", "boca de sino"]],
  [/\b(?:baggy|jambes? larges?|coupe large|wide leg)\b/, ["baggy", "baggy", "weit", "ancho", "largo", "largo"]],
  [/\b(?:fuselee?s?|tapered)\b/, ["fuselé", "tapered", "tapered", "tapered", "affusolato", "afunilado"]],
  [/\bmom\b/, ["mom", "mom fit", "mom fit", "mom fit", "mom fit", "mom fit"]],
  [/\bboyfriend\b/, ["boyfriend", "boyfriend", "boyfriend", "boyfriend", "boyfriend", "boyfriend"]],
  [/\bcargo\b/, ["cargo", "cargo", "cargo", "cargo", "cargo", "cargo"]],
  [/\btaille haute\b/, ["taille haute", "high waist", "high waist", "tiro alto", "vita alta", "cintura alta"]],
  [/\b(?:oversize|oversized)\b/, ["oversize", "oversized", "oversize", "oversize", "oversize", "oversize"]],
  [/\bcol v\b/, ["col V", "v-neck", "v-ausschnitt", "cuello en V", "scollo a V", "decote em V"]],
  [/\bcol roule\b/, ["col roulé", "turtleneck", "rollkragen", "cuello alto", "collo alto", "gola alta"]],
  [/\b(?:col zippe|demi[- ]zip|quart de zip|half zip|quarter zip)\b/, ["col zippé", "half zip", "troyer", "media cremallera", "mezza zip", "meio fecho"]],
  [/\bmanches longues\b/, ["manches longues", "long sleeve", "langarm", "manga larga", "maniche lunghe", "manga comprida"]],
  [/\bmanches courtes\b/, ["manches courtes", "short sleeve", "kurzarm", "manga corta", "maniche corte", "manga curta"]],
  [/\b(?:rayee?s?|rayures)\b/, ["rayé", "striped", "gestreift", "rayas", "a righe", "às riscas"]],
  [/\b(?:carreaux|tartan)\b/, ["à carreaux", "checked", "kariert", "cuadros", "a quadri", "xadrez"]],
  [/\b(?:fleurie?s?|fleurs)\b/, ["fleuri", "floral", "geblümt", "flores", "a fiori", "floral"]],
  [/\b(?:brodee?s?|broderies?)\b/, ["brodé", "embroidered", "bestickt", "bordado", "ricamato", "bordado"]],
  [/\b(?:torsadee?s?|torsades)\b/, ["torsadé", "cable knit", "zopfmuster", "trenzado", "a trecce", "entrançado"]],
  [/\bvintage\b/, ["vintage", "vintage", "vintage", "vintage", "vintage", "vintage"]],
  [/\bstreetwear\b/, ["streetwear", "streetwear", "streetwear", "streetwear", "streetwear", "streetwear"]],
];

const COLORS: Record<string, Langs> = {
  Noir: ["noir", "black", "schwarz", "negro", "nero", "preto"],
  Gris: ["gris", "grey", "grau", "gris", "grigio", "cinzento"],
  Blanc: ["blanc", "white", "weiß", "blanco", "bianco", "branco"],
  Crème: ["crème", "cream", "creme", "crema", "crema", "creme"],
  Beige: ["beige", "beige", "beige", "beige", "beige", "bege"],
  Abricot: ["abricot", "apricot", "apricot", "albaricoque", "albicocca", "alperce"],
  Orange: ["orange", "orange", "orange", "naranja", "arancione", "laranja"],
  Corail: ["corail", "coral", "koralle", "coral", "corallo", "coral"],
  Rouge: ["rouge", "red", "rot", "rojo", "rosso", "vermelho"],
  Bordeaux: ["bordeaux", "burgundy", "bordeaux", "burdeos", "bordeaux", "bordô"],
  Fuchsia: ["fuchsia", "fuchsia", "fuchsia", "fucsia", "fucsia", "fúcsia"],
  Rose: ["rose", "pink", "rosa", "rosa", "rosa", "rosa"],
  Violet: ["violet", "purple", "lila", "morado", "viola", "roxo"],
  Lila: ["lilas", "lilac", "flieder", "lila", "lilla", "lilás"],
  "Bleu clair": ["bleu clair", "light blue", "hellblau", "azul claro", "azzurro", "azul claro"],
  Bleu: ["bleu", "blue", "blau", "azul", "blu", "azul"],
  Marine: ["bleu marine", "navy", "dunkelblau", "azul marino", "blu navy", "azul marinho"],
  Turquoise: ["turquoise", "turquoise", "türkis", "turquesa", "turchese", "turquesa"],
  Menthe: ["vert menthe", "mint", "mint", "menta", "menta", "menta"],
  Vert: ["vert", "green", "grün", "verde", "verde", "verde"],
  "Vert foncé": ["vert foncé", "dark green", "dunkelgrün", "verde oscuro", "verde scuro", "verde escuro"],
  Kaki: ["kaki", "khaki", "khaki", "caqui", "kaki", "caqui"],
  Marron: ["marron", "brown", "braun", "marrón", "marrone", "castanho"],
  Moutarde: ["moutarde", "mustard", "senfgelb", "mostaza", "senape", "mostarda"],
  Jaune: ["jaune", "yellow", "gelb", "amarillo", "giallo", "amarelo"],
  Argenté: ["argenté", "silver", "silber", "plateado", "argento", "prateado"],
  Doré: ["doré", "gold", "gold", "dorado", "oro", "dourado"],
  Multicolore: ["multicolore", "multicolour", "bunt", "multicolor", "multicolore", "multicolor"],
};

/** Nuances écrites dans le titre : plus précises que la couleur de Vinted. */
const SHADES: Entry[] = [
  [/\bbleu delave\b/, ["bleu délavé", "washed blue", "blau verwaschen", "azul desgastado", "blu slavato", "azul desbotado"]],
  [/\bbleu brut\b/, ["bleu brut", "raw denim", "dunkelblau", "azul oscuro", "blu scuro", "azul escuro"]],
  [/\bbleu fonce\b/, ["bleu foncé", "dark blue", "dunkelblau", "azul oscuro", "blu scuro", "azul escuro"]],
  [/\bbleu (?:clair|ciel)\b/, ["bleu clair", "light blue", "hellblau", "azul claro", "azzurro", "azul claro"]],
  [/\bbleu (?:marine|nuit)\b/, ["bleu marine", "navy", "dunkelblau", "azul marino", "blu navy", "azul marinho"]],
  [/\bgris (?:anthracite|fonce)\b/, ["gris foncé", "dark grey", "dunkelgrau", "gris oscuro", "grigio scuro", "cinzento escuro"]],
  [/\bgris clair\b/, ["gris clair", "light grey", "hellgrau", "gris claro", "grigio chiaro", "cinzento claro"]],
  [/\bgris chine\b/, ["gris chiné", "heather grey", "grau meliert", "gris jaspeado", "grigio melange", "cinzento mesclado"]],
  [/\bgris (?:delave|effet vintage)\b/, ["gris délavé", "washed grey", "grau verwaschen", "gris desgastado", "grigio slavato", "cinzento desbotado"]],
  [/\bnoir delave\b/, ["noir délavé", "washed black", "schwarz verwaschen", "negro desgastado", "nero slavato", "preto desbotado"]],
];

const MATERIALS: Entry[] = [
  [/\bcachemire\b/, ["cachemire", "cashmere", "kaschmir", "cachemira", "cashmere", "caxemira"]],
  [/\b(?:laine|merinos)\b/, ["laine", "wool", "wolle", "lana", "lana", "lã"]],
  [/\bmohair\b/, ["mohair", "mohair", "mohair", "mohair", "mohair", "mohair"]],
  [/\b(?:similicuir|simili ?cuir|faux cuir)\b/, ["similicuir", "faux leather", "kunstleder", "polipiel", "ecopelle", "pele sintética"]],
  [/\bcuir\b/, ["cuir", "leather", "leder", "cuero", "pelle", "pele"]],
  [/\bdaim\b/, ["daim", "suede", "wildleder", "ante", "camoscio", "camurça"]],
  [/\bvelours cotele\b/, ["velours côtelé", "corduroy", "cord", "pana", "velluto a coste", "bombazine"]],
  [/\bsoie\b/, ["soie", "silk", "seide", "seda", "seta", "seda"]],
  [/\blin\b/, ["lin", "linen", "leinen", "lino", "lino", "linho"]],
  [/\bpolaire\b/, ["polaire", "fleece", "fleece", "polar", "pile", "polar"]],
  [/\bcoton\b/, ["coton", "cotton", "baumwolle", "algodón", "cotone", "algodão"]],
];

const AUDIENCES: Record<string, Langs> = {
  homme: ["homme", "men", "herren", "hombre", "uomo", "homem"],
  femme: ["femme", "women", "damen", "mujer", "donna", "mulher"],
  fille: ["fille", "girls", "mädchen", "niña", "bambina", "menina"],
  garçon: ["garçon", "boys", "jungen", "niño", "bambino", "menino"],
  enfant: ["enfant", "kids", "kinder", "niños", "bambini", "criança"],
};

/**
 * Autres mots que les acheteurs tapent pour le même article, par type (premier mot de TYPES).
 * Uniquement des synonymes et le style courant de la pièce, jamais un modèle ni une époque.
 */
const SYNONYMS: Record<string, Partial<Record<0 | 1 | 2 | 3 | 4 | 5, string[]>>> = {
  jean: { 0: ["jeans", "pantalon", "denim", "streetwear", "casual"], 1: ["denim", "streetwear", "casual"], 2: ["jeanshose", "denim"], 3: ["pantalón vaquero", "tejanos"], 4: ["pantaloni", "denim"], 5: ["jeans", "denim"] },
  "veste en jean": { 0: ["blouson", "denim", "streetwear", "casual"], 1: ["jean jacket", "trucker jacket", "streetwear"], 2: ["denimjacke"], 3: ["cazadora vaquera"], 4: ["giubbotto di jeans"], 5: ["blusão de ganga"] },
  "short en jean": { 0: ["denim", "casual"], 1: ["jean shorts"], 2: ["kurze hose"], 3: ["pantalón corto"], 4: ["pantaloncini"], 5: ["calções"] },
  pull: { 0: ["pullover", "maille", "tricot", "casual"], 1: ["jumper", "knitwear", "casual"], 2: ["strickpullover"], 3: ["suéter"], 4: ["pullover"], 5: ["malha"] },
  sweat: { 0: ["sweatshirt", "streetwear", "casual"], 1: ["crewneck", "streetwear"], 2: ["pullover"], 3: ["jersey"], 4: ["maglia"], 5: ["camisola"] },
  "sweat à capuche": { 0: ["hoodie", "sweatshirt", "streetwear", "casual"], 1: ["hooded sweatshirt", "streetwear"], 2: ["hoodie"], 3: ["hoodie"], 4: ["hoodie"], 5: ["hoodie"] },
  "t-shirt": { 0: ["tee shirt", "haut", "streetwear", "casual"], 1: ["tee", "top", "streetwear"], 2: ["shirt", "oberteil"], 3: ["playera"], 4: ["t-shirt"], 5: ["camisola"] },
  chemise: { 0: ["haut", "casual"], 1: ["button up", "casual"], 2: ["oberhemd"] },
  polo: { 0: ["haut", "casual"], 1: ["casual"], 2: ["polohemd"] },
  pantalon: { 0: ["bas", "casual"], 1: ["pants", "casual"], 2: ["stoffhose"] },
  jogging: { 0: ["survêtement", "streetwear"], 1: ["sweatpants", "streetwear"], 2: ["trainingshose"], 3: ["chándal"], 4: ["tuta"], 5: ["fato de treino"] },
  veste: { 0: ["blouson", "casual"], 1: ["casual"], 3: ["cazadora"], 4: ["giubbotto"], 5: ["blusão"] },
  doudoune: { 0: ["veste", "blouson", "hiver"], 1: ["down jacket", "winter"], 2: ["steppjacke", "winter"], 3: ["chaqueta", "invierno"], 4: ["giubbotto", "inverno"], 5: ["blusão", "inverno"] },
  manteau: { 0: ["veste", "hiver"], 1: ["winter"], 2: ["winter"], 3: ["invierno"], 4: ["inverno"], 5: ["inverno"] },
  baskets: { 0: ["sneakers", "chaussures"], 1: ["trainers", "shoes"], 2: ["schuhe"], 3: ["deportivas"], 4: ["scarpe"], 5: ["ténis"] },
  "maillot de bain": { 0: ["plage", "été"], 1: ["swimsuit", "beach"], 2: ["badeanzug"], 3: ["playa"], 4: ["mare"], 5: ["praia"] },
};

const SECOND_HAND: Langs = ["seconde main", "second hand", "gebraucht", "segunda mano", "seconda mano", "segunda mão"];

/** Rayon de la catégorie, écrit après la taille : « homme », « femme », « fille »… Null hors vêtements. */
export function audienceOf(categoryKey: string | null | undefined): string | null {
  if (!categoryKey) return null;
  if (categoryKey.startsWith("h.")) return "homme";
  if (categoryKey.startsWith("f.")) return "femme";
  if (categoryKey.startsWith("e.filles")) return "fille";
  if (categoryKey.startsWith("e.garcons")) return "garçon";
  if (categoryKey.startsWith("e.")) return "enfant";
  return null;
}

function firstType(text: string): Langs | null {
  let best: { at: number; words: Langs } | null = null;
  for (const [re, words] of TYPES) {
    const at = text.search(re);
    if (at >= 0 && (!best || at < best.at)) best = { at, words };
  }
  return best?.words ?? null;
}

export interface KeywordSource {
  title?: string | null;
  presentation?: string | null;
  brand?: string | null;
  color?: string | null;
  size?: string | null;
  material?: string | null;
  categoryKey?: string | null;
}

/** Une ligne de mots-clés par langue, séparées par une ligne vide. Null si le type d'article est inconnu. */
export function keywordsFor(item: KeywordSource): string | null {
  const title = norm(item.title ?? "");
  const labels = (resolveCategory(item.categoryKey)?.labels ?? []).map(norm);
  // Le titre d'abord, puis la catégorie, de la plus précise à la plus large.
  const type = [title, ...labels.toReversed()].reduce<Langs | null>((found, text) => found ?? firstType(text), null);
  if (!type) return null;

  const text = [title, norm(item.presentation ?? ""), labels.at(-1) ?? ""].join(" | ");
  const details = DETAILS.filter(([re]) => re.test(text)).map(([, w]) => w);
  const shade = SHADES.find(([re]) => re.test(title))?.[1];
  const colors = shade ? [shade] : splitColors(item.color).flatMap((c) => (COLORS[c] ? [COLORS[c]] : []));
  const material = MATERIALS.find(([re]) => re.test(norm(item.material ?? "")))?.[1];
  const audience = audienceOf(item.categoryKey);

  const brand = item.brand?.trim().toLowerCase().replace(/’/g, "'") || null;
  const model = /\b([4-7]\d\d)\b/.exec(brand?.includes("levi") ? title : "")?.[1] ?? null;
  const size = item.size?.split(/ - | \/ /)[0]?.replace("/", " ").trim() || null;

  const own: (string | null)[] = brand ? [brand, brand.replace(/'/g, ""), model && `${brand} ${model}`, model] : [];
  return ([0, 1, 2, 3, 4, 5] as const)
    .map((i) => {
      const words = [
        type[i],
        ...(i === 0 ? own : i === 1 ? [brand && [brand, model].filter(Boolean).join(" ")] : []),
        ...[...details, ...colors, material, audience ? AUDIENCES[audience] : null].map((w) => w?.[i]),
        ...(SYNONYMS[type[0]]?.[i] ?? []),
        ["friperie", "thrift", null, null, null, null][i],
        SECOND_HAND[i],
        i === 0 ? size : null,
      ].filter((w): w is string => !!w);
      return [...new Set(words)].join(", ");
    })
    .join("\n\n");
}

/** Mots de marque qui ne sont pas une vraie marque : inutiles dans un titre. */
const NOT_A_BRAND = /^(?:sans marque|vintage dressing|inconnue?|autre|aucune)$/;

/**
 * Le titre de la fiche, avec la marque et la couleur ajoutées à la fin si elles manquent.
 * Rien n'est changé dans les mots écrits par la personne.
 */
export function completeTitle(item: KeywordSource): string | null {
  const title = item.title?.trim();
  if (!title) return null;
  const t = norm(title);
  const brand = item.brand?.trim();
  const out = [title];
  if (brand && !NOT_A_BRAND.test(norm(brand)) && !t.replace(/'/g, "").includes(norm(brand).replace(/'/g, "").split(" ")[0])) out.push(brand);
  const color = splitColors(item.color)[0];
  if (color && COLORS[color] && !vintedColor(title)) out.push(COLORS[color][0]);
  return out.join(" ");
}
