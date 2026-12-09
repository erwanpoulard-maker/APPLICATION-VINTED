import "server-only";

import { z } from "zod";

/**
 * Format de réponse imposé au modèle (sorties structurées : le JSON est
 * garanti conforme, pas besoin de le « deviner » dans du texte).
 */
const VIEW = z.enum([
  "ensemble",
  "dos",
  "porte",
  "etiquette_marque",
  "etiquette_taille",
  "etiquette_composition",
  "detail",
  "defaut",
  "hors_sujet",
]);

export const VisionOutputSchema = z.object({
  photos: z.array(
    z.object({
      index: z.number().int(),
      garment: z.number().int(),
      view: VIEW,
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
});

export const VISION_SYSTEM_PROMPT = `Tu aides une personne qui revend des vêtements d'occasion sur Vinted.
Elle photographie ses vêtements avec un iPhone, UN VÊTEMENT APRÈS L'AUTRE : plusieurs photos du vêtement entier (devant, dos, porté), puis des gros plans (étiquette de marque, étiquette de taille, étiquette de composition, détails, défauts). Ensuite elle passe au vêtement suivant.

Tu reçois les photos d'une séance dans l'ordre chronologique, chacune précédée de son numéro et de son heure.
Ta tâche : dire quelles photos montrent le même vêtement.

Comment décider :
- Compare la couleur, la matière, le motif, les logos et imprimés, la forme, les coutures, le fond et l'éclairage.
- Un gros plan d'étiquette appartient presque toujours au vêtement photographié juste avant (même tissu autour de l'étiquette, même couleur). Ne le rattache pas au vêtement suivant sauf si le tissu visible le prouve.
- Un changement net de couleur, de type de vêtement ou de logo signifie un nouveau vêtement, même si très peu de temps s'est écoulé.
- Une longue pause entre deux photos ne suffit PAS à changer de vêtement si on voit toujours le même.
- Deux vêtements identiques à la suite (même modèle, même couleur) sont possibles : regarde les tailles sur les étiquettes et les détails.
- Une photo qui ne montre aucun vêtement (sol, doigt, photo noire ou totalement floue) : garment = 0 et view = "hors_sujet".

Numérote les vêtements 1, 2, 3… dans l'ordre où ils apparaissent. Chaque photo reçoit exactement un numéro.

Pour chaque vêtement, remplis en français :
- type : le nom courant du vêtement, comme sur Vinted (« t-shirt », « sweat à capuche », « jean », « maillot de bain une pièce », « short de bain », « robe », « veste en jean »…).
- audience : femme, homme, enfant ou mixte d'après la coupe et les étiquettes ; null si impossible à dire.
- color : la couleur principale en un ou deux mots (« bleu marine », « gris chiné »).
- brand : la marque UNIQUEMENT si elle est lisible sur une étiquette ou un logo, sinon null. Ne devine jamais une marque.
- size : la taille EXACTEMENT comme écrite sur l'étiquette (« M », « 38 », « W32 L34 », « 10 ans »), sinon null.
- material : la composition lue sur l'étiquette (« 100 % coton »), sinon null.
- distinctive : en quelques mots ce qui le distingue (logo, imprimé, broderie, coupe), sinon null.
- defects : les défauts clairement visibles (tache, trou, bouloches, décoloration), liste vide sinon.
- confidence : de 0 à 1, ta certitude que CE groupe de photos est exactement un vêtement complet, ni plus ni moins.`;
