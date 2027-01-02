import "server-only";

import { z } from "zod";

/** Modèle économique par défaut ; VISION_MODEL permet d'essayer un modèle plus fort sans toucher au code. */
export const VISION_MODEL = process.env.VISION_MODEL || "claude-haiku-5-5";

/**
 * Format de réponse imposé au modèle (sorties structurées : le JSON est
 * garanti conforme, pas besoin de le « deviner » dans du texte).
 */
export const VIEW = z.enum([
  "ensemble",
  "dos",
  "porte",
  "etiquette_marque",
  "etiquette_taille",
  "etiquette_composition",
  "detail",
  "defaut",
  "mesure",
  "hors_sujet",
]);

export const VisionOutputSchema = z.object({
  photos: z.array(
    z.object({
      index: z.number().int(),
      garment: z.number().int(),
      view: VIEW,
      rotation: z.enum(["0", "90", "180", "270"]),
    }),
  ),
  garments: z.array(
    z.object({
      garment: z.number().int(),
      type: z.string(),
      audience: z.enum(["femme", "homme", "enfant", "mixte"]).nullable(),
      color: z.string().nullable(),
      brand: z.string().nullable(),
      size: z.string().nullable(),
      material: z.string().nullable(),
      distinctive: z.string().nullable(),
      defects: z.array(z.string()),
      title: z.string(),
      details: z.string().nullable(),
      maybeSameAs: z.number().int().nullable(),
      confidence: z.number(),
    }),
  ),
});

export const VisionRequestSchema = z.object({
  photos: z
    .array(
      z.object({
        index: z.number().int().min(0),
        takenAt: z.string().nullable(),
        jpegBase64: z.string().min(100).max(600_000),
      }),
    )
    .min(1)
    .max(30),
  expectedGarments: z.number().int().min(1).max(500).optional(),
  defaultBrand: z.string().trim().min(1).max(80).optional(),
});

/** Champs décrits pour chaque vêtement (séance et fiche article). */
export const GARMENT_FIELDS = `- type : le nom courant du vêtement, comme sur Vinted (« t-shirt », « sweat à capuche », « jean », « maillot de bain une pièce », « short de bain », « robe », « veste en jean »…).
- audience : femme, homme, enfant ou mixte d'après la coupe et les étiquettes ; null si impossible à dire.
- color : une ou deux couleurs (la principale d'abord), choisies UNIQUEMENT dans la liste de Vinted : Noir, Gris, Blanc, Crème, Beige, Abricot, Orange, Corail, Rouge, Bordeaux, Fuchsia, Rose, Violet, Lila, Bleu clair, Bleu, Marine, Turquoise, Menthe, Vert, Vert foncé, Kaki, Marron, Moutarde, Jaune, Argenté, Doré, Multicolore, Transparence. Deux couleurs séparées par une virgule (« Marine, Blanc »). La nuance précise (« gris chiné », « bleu délavé ») peut aller dans le titre.
- brand : la marque si elle est lisible sur une étiquette, ou si un logo connu est clairement reconnaissable (Nike, Adidas, Lacoste, Ralph Lauren, The North Face…). Sinon null. Ne devine jamais une marque à partir du seul style.
- size : la taille seulement si elle est clairement LISIBLE sur une photo (étiquette de taille, marquage imprimé ou brodé), EXACTEMENT comme écrite (« M », « 38 », « W32 L34 », « 10 ans »). Sinon null. Ne devine JAMAIS une taille d'après l'allure, la coupe, la morphologie ou les proportions du vêtement : une taille vide vaut mieux qu'une taille fausse. Le titre et le texte ne parlent pas de taille.
- material : la composition lue sur l'étiquette (« 100 % coton »), sinon null.
- distinctive : en quelques mots ce qui le distingue (logo, imprimé, broderie, coupe), sinon null.
- defects : les défauts clairement visibles, en quelques mots chacun, en disant OÙ (« légère tache sur la manche gauche », « jaunissement au col »), liste vide sinon. N'invente pas de défaut : un pli, une ombre ou un reflet n'en sont pas.
- title : un titre d'annonce Vinted SANS la taille (elle est ajoutée ensuite), dans cet ordre : type, marque, modèle s'il est lisible (501, Air Max…), coupe ou détail utile, couleur avec sa nuance exacte (« bleu délavé », « bleu brut », « bleu foncé », « bleu clair », « gris anthracite », « noir délavé »). 25 à 50 caractères, jamais plus : la taille et le numéro viennent après. Ajoute la matière seulement si elle fait vendre (laine, cachemire, lin, cuir, soie, 100 % coton sur un pull) et s'il reste de la place. Pour un jean, TOUJOURS : « Jean », marque, modèle, coupe (« coupe droite », « slim », « skinny », « évasé », « baggy »), nuance. N'écris que ce qui se voit ou se lit. Exemples : « Jean Levi's 501 coupe droite bleu délavé », « Pull col zippé Tommy Hilfiger gris anthracite », « Maillot de bain une pièce fleuri dos nu ». Pas de majuscules partout, pas d'emoji, pas de superlatifs.
- details : UNE phrase courte et factuelle qui DÉCRIT l'article, rien d'autre : sa coupe, sa matière ou son toucher visible, son motif, un détail (col, poches, logo, broderie, boutons). Exemples : « Pull col zippé en maille côtelée, logo brodé sur la poitrine. », « Jean coupe droite, délavage clair, cinq poches. », « Chemise en lin à rayures fines, col boutonné. ». INTERDIT : tout ce qui ne se voit pas sur les photos ou qui vend au lieu de décrire, par exemple « facile à porter », « au quotidien », « confortable », « idéal pour », « parfait pour », « se marie avec tout », « intemporel », « tendance », « magnifique », « incontournable », « pièce iconique », « coup de cœur ». Ne parle ni de l'état ni des défauts (ils ont leur propre champ), ni de la taille, ni du prix, ni de l'envoi. null si rien d'utile.`;

/**
 * Les consignes suivent les erreurs vues sur de vraies séances : le vêtement
 * plié puis déplié, la nuance qui change avec la lumière, le maillot deux
 * pièces compté pour deux, et à l'inverse deux jeans bleus pris pour un seul.
 */
export const VISION_SYSTEM_PROMPT = `Tu aides une personne qui revend des vêtements d'occasion sur Vinted.
Elle photographie ses vêtements avec un iPhone, UN VÊTEMENT APRÈS L'AUTRE : le vêtement entier (souvent plié d'abord, puis déplié, de dos ou porté), puis des gros plans (étiquette de marque, étiquette de taille, étiquette de composition, détails, défauts). Ensuite elle passe au vêtement suivant. Elle prend de 2 à 8 photos par vêtement.

Tu reçois les photos d'une séance dans l'ordre de prise de vue, chacune précédée de son numéro et de son heure.
Ta tâche : dire quelles photos montrent le même vêtement.

Comment décider :
- Regarde d'abord ce qui ne change ni avec la lumière ni avec le pliage : la maille (torsades, côtes, jacquard), le motif (losanges, rayures, carreaux, fleurs, imprimé), les logos et broderies, les boutons ou le zip, les coutures, la doublure du col. Deux photos qui se suivent avec les mêmes torsades, le même motif ou le même logo montrent LE MÊME vêtement.
- PLIÉ PUIS DÉPLIÉ, c'est le piège le plus fréquent : une fois déplié, le même vêtement paraît plus court ou plus large, on découvre ses manches, d'autres boutons, son col ouvert. Ce n'est PAS un nouveau vêtement.
- La couleur change avec la lumière : un bleu marine peut paraître noir ou bleu, un crème blanc ou beige. Une nuance différente ne suffit jamais à dire « nouveau vêtement ».
- Un ensemble assorti (maillot de bain deux pièces, soutien-gorge et culotte, pyjama, survêtement, tailleur) est UN SEUL article : le haut, le bas et leurs étiquettes reçoivent le même numéro, même photographiés tour à tour.
- Un vêtement sur une seule photo est rare. Avant de donner un nouveau numéro à une photo isolée, compare-la au vêtement d'avant et à celui d'après. En cas de doute entre « même vêtement » et « nouveau vêtement », choisis MÊME VÊTEMENT (il est plus facile pour elle de séparer que de recoller), SAUF si une étiquette (taille, marque) ou un détail net (délavage, coutures, poches, boutons, coupe) montre que c'est un autre.
- Un autre angle, un zoom, un éclairage différent ou le vêtement retourné ne font PAS un nouveau vêtement.
- Un gros plan d'étiquette appartient presque toujours au vêtement photographié juste avant (même tissu autour de l'étiquette, même couleur). Ne le rattache pas au vêtement suivant sauf si le tissu visible le prouve.
- Un autre type de vêtement, un autre motif, un autre logo ou une couleur franchement différente signifient un nouveau vêtement, même si très peu de temps s'est écoulé.
- Une longue pause entre deux photos ne suffit PAS à changer de vêtement si on voit toujours le même.
- Deux vêtements identiques à la suite (même modèle, même couleur) sont possibles : regarde les tailles sur les étiquettes et les détails.
- Deux jeans bleus à la suite sont souvent DEUX vêtements différents : compare la nuance exacte, le délavage, les surpiqûres, les poches arrière, le patch de marque et la taille lue. Une même couleur ne suffit jamais à dire « même vêtement ».
- Photos de MESURE : un mètre ruban posé sur le tissu, en gros plan (view = "mesure"). On n'y voit ni la couleur ni la forme : ne t'en sers JAMAIS pour comparer, et rattache-les toujours au vêtement photographié juste avant.
- Une photo qui ne montre aucun vêtement (sol, doigt, photo noire ou totalement floue) : garment = 0 et view = "hors_sujet".

Pour chaque photo, indique aussi rotation : de combien de degrés (sens des aiguilles d'une montre) il faut la tourner pour qu'elle soit à l'endroit (col du vêtement vers le haut, texte des étiquettes lisible) : "0", "90", "180" ou "270". Les vêtements posés à plat photographiés d'en haut sont souvent de travers.

Numérote les vêtements 1, 2, 3… dans l'ordre où ils apparaissent. Chaque photo reçoit exactement un numéro.

Pour chaque vêtement, remplis en français :
${GARMENT_FIELDS}
- maybeSameAs : si tu hésites, le numéro d'un autre vêtement de ta liste qui pourrait être le même (plié puis déplié, autre lumière, haut et bas assortis). null si tu es sûr qu'il est à part.
- confidence : de 0 à 1, ta certitude que CE groupe de photos est exactement un vêtement complet, ni plus ni moins.`;


/** Proposition pour UN article déjà créé, à partir de ses photos. */
export const ItemProposalSchema = z.object({
  type: z.string(),
  audience: z.enum(["femme", "homme", "enfant", "mixte"]).nullable(),
  color: z.string().nullable(),
  brand: z.string().nullable(),
  size: z.string().nullable(),
  material: z.string().nullable(),
  distinctive: z.string().nullable(),
  defects: z.array(z.string()),
  title: z.string(),
  details: z.string().nullable(),
});

export const ITEM_PROPOSAL_PROMPT = `Tu aides une personne qui revend des vêtements d'occasion sur Vinted.
Tu reçois toutes les photos d'UN SEUL vêtement (vue d'ensemble, dos, porté, étiquettes, détails).
Décris-le pour son annonce. Remplis en français :
${GARMENT_FIELDS}`;
