import { z } from "zod";

/**
 * Même vêtement photographié deux fois : une séance « en entier + étiquettes »,
 * puis une autre (mesures, oubli…), ou un article déjà en stock rephotographié.
 * Dans la séance, une ressemblance sûre est réunie d'office (avec « Annuler ») ;
 * un article déjà enregistré ne reçoit jamais de photo sans un clic.
 */

export const TwinsRequestSchema = z.object({
  groups: z
    .array(
      z.object({
        n: z.number().int().min(1),
        takenAt: z.string().nullable(),
        label: z.string().max(200).nullable(),
        /** Photo seule, pas encore rangée dans un vêtement. */
        single: z.boolean().optional(),
        photos: z.array(z.string().min(100).max(400_000)).min(1).max(3),
      }),
    )
    .min(1)
    .max(40),
});
export type TwinsRequest = z.infer<typeof TwinsRequestSchema>;

export const TwinsOutputSchema = z.object({
  twins: z.array(
    z.object({
      group: z.number().int(),
      sameAsGroup: z.number().int().nullable(),
      sameAsCode: z.string().nullable(),
      confidence: z.number(),
      reason: z.string(),
    }),
  ),
});

export interface TwinSuggestion {
  /** Numéro du vêtement (1 = premier de la séance). */
  group: number;
  /** Vêtement plus haut dans la même séance, ou article déjà enregistré. */
  target: { kind: "group"; n: number } | { kind: "item"; itemId: string; code: string; title: string | null };
  confidence: number;
  reason: string;
}

export const TWINS_PROMPT = `Tu aides une personne qui revend des vêtements d'occasion. Elle photographie parfois le même vêtement en plusieurs séances : par exemple d'abord le vêtement entier avec ses étiquettes, puis un autre jour le même vêtement avec un mètre ruban pour les mesures. Les étiquettes (taille W/L, modèle, marque) sont le meilleur indice : un jean vu de loin sans étiquette peut correspondre aux étiquettes d'un autre groupe. Elle a aussi parfois rephotographié un vêtement déjà enregistré comme article.
Tu reçois les vêtements d'une séance d'import, numérotés dans l'ordre de prise de vue (« Vêtement 1 », « Vêtement 2 »…), avec une à trois photos chacun (photo d'ensemble, puis détails ou mesures : sur les photos de mesure, regarde le tissu, le délavage, les coutures), puis éventuellement les articles déjà en stock (code + photo principale).
Viennent ensuite éventuellement des « Photo seule N » : des photos isolées, souvent la photo d'ensemble d'un vêtement dont les gros plans (étiquettes, mesures) sont dans un des vêtements de la liste. Pour une photo seule, sameAsGroup peut désigner N'IMPORTE QUEL vêtement de la liste (avant ou après), jamais une autre photo seule.
Le même vêtement peut être PLIÉ dans un groupe et DÉPLIÉ dans l'autre : il paraît alors plus court ou plus large, avec d'autres boutons visibles et une nuance différente. Fie-toi à la maille (torsades, côtes), au motif, au logo, aux coutures. Un haut et un bas assortis (maillot deux pièces, survêtement, pyjama) sont un seul article.
Pour chaque vêtement (ou photo seule) qui est le MÊME vêtement physique qu'un vêtement plus haut dans la liste (numéro plus petit) ou qu'un article en stock, renvoie :
- group : son numéro,
- sameAsGroup : le numéro du vêtement plus haut identique, sinon null,
- sameAsCode : le code exact de l'article en stock identique (ex. A-0012), sinon null (un seul des deux est rempli),
- confidence : de 0 à 1. Deux jeans de même couleur se ressemblent beaucoup : compare la coupe, le délavage, les usures, les coutures, la couleur des surpiqûres, les poches, les revers, les déchirures, les patchs et étiquettes visibles. Au-dessus de 0,8 seulement si plusieurs détails précis concordent.
- reason : en quelques mots, les détails qui concordent (ou le doute).
Ne mets pas un vêtement en double de lui-même, ni de deux vêtements à la fois. Un vêtement unique n'apparaît pas dans la liste. Liste vide si aucun doublon.`;
