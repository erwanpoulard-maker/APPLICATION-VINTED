/**
 * Couleurs proposées par Vinted, dans l'ordre de son sélecteur (captures de
 * l'utilisateur, déc. 2026 ; Noir, Gris et Blanc ouvrent la liste sur Vinted).
 * Vinted accepte jusqu'à deux couleurs par article.
 *
 * Fichier de DONNÉES : ajouter ou renommer une couleur se fait ici.
 * `hex` sert seulement à dessiner la pastille.
 */
export interface VintedColor {
  name: string;
  hex: string;
  /** Mots qui désignent cette couleur (pour ranger « bleu nuit » dans Marine, etc.). */
  aliases?: string[];
}

export const VINTED_COLORS: VintedColor[] = [
  { name: "Noir", hex: "#000000", aliases: ["noire", "anthracite fonce", "black"] },
  { name: "Gris", hex: "#919191", aliases: ["grise", "anthracite", "chine", "gris chine", "gris clair", "gris fonce", "grey", "gray"] },
  { name: "Blanc", hex: "#FFFFFF", aliases: ["blanche", "white", "blanc casse"] },
  { name: "Crème", hex: "#F4F1DE", aliases: ["creme", "ecru", "ivoire", "ecru", "off white"] },
  { name: "Beige", hex: "#F4E0C8", aliases: ["sable", "camel", "taupe", "nude", "greige"] },
  { name: "Abricot", hex: "#FFCC98", aliases: ["peche"] },
  { name: "Orange", hex: "#FFA500" },
  { name: "Corail", hex: "#FF8C3B" },
  { name: "Rouge", hex: "#CC3300", aliases: ["rouge vif", "red"] },
  { name: "Bordeaux", hex: "#AE2E3D", aliases: ["lie de vin", "grenat", "pourpre"] },
  { name: "Fuchsia", hex: "#FF0080", aliases: ["rose fuchsia", "magenta"] },
  { name: "Rose", hex: "#FFCBCB", aliases: ["rose pale", "rose poudre", "vieux rose", "pink"] },
  { name: "Violet", hex: "#800080", aliases: ["prune", "aubergine", "mauve fonce"] },
  { name: "Lila", hex: "#D297D2", aliases: ["lilas", "mauve", "lavande", "parme"] },
  { name: "Bleu clair", hex: "#89CFF0", aliases: ["bleu ciel", "ciel", "bleu pale", "bleu delave clair"] },
  { name: "Bleu", hex: "#007BC4", aliases: ["bleu roi", "bleu jean", "bleu denim", "denim", "indigo", "bleu moyen", "blue"] },
  { name: "Marine", hex: "#35358D", aliases: ["bleu marine", "bleu nuit", "navy", "bleu fonce"] },
  { name: "Turquoise", hex: "#B7DEE8", aliases: ["bleu canard", "canard", "petrole", "bleu petrole", "cyan"] },
  { name: "Menthe", hex: "#A2FFCB", aliases: ["vert d'eau", "vert menthe", "vert pastel"] },
  { name: "Vert", hex: "#369A3D", aliases: ["vert pomme", "vert sapin", "green"] },
  { name: "Vert foncé", hex: "#336633", aliases: ["vert fonce", "vert bouteille", "vert anglais", "vert foret"] },
  { name: "Kaki", hex: "#86814A", aliases: ["olive", "vert olive", "vert kaki", "militaire"] },
  { name: "Marron", hex: "#663300", aliases: ["brun", "chocolat", "cognac", "caramel", "tabac", "brown"] },
  { name: "Moutarde", hex: "#E3B53B", aliases: ["ocre", "jaune moutarde"] },
  { name: "Jaune", hex: "#FFF200", aliases: ["jaune vif", "yellow"] },
  { name: "Argenté", hex: "#C0C0C0", aliases: ["argente", "argent", "silver"] },
  { name: "Doré", hex: "#D4A017", aliases: ["dore", "or", "gold"] },
  { name: "Multicolore", hex: "conic", aliases: ["multicolor", "multicolors", "multicolores", "multi", "bariole", "arc en ciel", "imprime", "motifs"] },
  { name: "Transparence", hex: "transparent", aliases: ["transparent", "translucide"] },
];
