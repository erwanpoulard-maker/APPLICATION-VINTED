/**
 * Types partagés (navigateur et serveur) de la reconnaissance visuelle.
 * Le schéma exact demandé au modèle est dans schema.ts (serveur seulement).
 */

/** Ce que montre une photo. Sert à repérer étiquettes et défauts. */
export type PhotoView =
  | "ensemble"
  | "dos"
  | "porte"
  | "etiquette_marque"
  | "etiquette_taille"
  | "etiquette_composition"
  | "detail"
  | "defaut"
  /** Gros plan d'un mètre ruban posé sur le tissu : illisible pour reconnaître le vêtement. */
  | "mesure"
  | "hors_sujet";

/** Ce que l'IA a lu sur un vêtement. Tout est indicatif, rien n'est enregistré sans validation. */
export interface GarmentInfo {
  /** « t-shirt », « maillot de bain », « jean »… */
  type: string;
  /** Rayon probable : femme, homme, enfant, mixte. */
  audience: "femme" | "homme" | "enfant" | "mixte" | null;
  color: string | null;
  /** Marque lue sur l'étiquette ou un logo, null si illisible. */
  brand: string | null;
  /** Taille lue sur l'étiquette, telle qu'écrite (« M », « 38 », « W32 L34 »). */
  size: string | null;
  /** Composition lue sur l'étiquette (« 100 % coton »). */
  material: string | null;
  /** Ce qui le distingue : logo, motif, imprimé… */
  distinctive: string | null;
  /** Défauts visibles (tache, trou, bouloches), vide si aucun. */
  defects: string[];
  /** Titre d'annonce proposé (« T-shirt Bisbee vert logo brodé »). */
  title?: string | null;
  /** Une ou deux phrases de présentation pour la description (coupe, style, détails). */
  details?: string | null;
}

/** Rotation à appliquer pour remettre la photo à l'endroit, en degrés horaires. */
export type Rotation = 0 | 90 | 180 | 270;

/** Photo envoyée à l'analyse : index dans la séance triée + image réduite. */
export interface VisionPhotoInput {
  index: number;
  /** Heure de prise de vue (ISO), aide le modèle à situer les pauses. */
  takenAt: string | null;
  /** JPEG ~768 px en base64 (sans préfixe data:). */
  jpegBase64: string;
}

export interface VisionRequest {
  photos: VisionPhotoInput[];
  /** Nombre d'articles annoncé par l'utilisateur pour ces photos, si connu. */
  expectedGarments?: number;
  /** Marque de tout le lot (commande fournisseur d'une seule marque). */
  defaultBrand?: string;
  /** Marques déjà vendues par l'utilisateur : aide à lire les logos. */
  knownBrands?: string[];
}

/** Un vêtement reconnu : une suite continue de photos de la séance. */
export interface VisionSegment {
  /** Index (dans la séance) des photos du vêtement, dans l'ordre chronologique. */
  indices: number[];
  info: GarmentInfo;
  /** Confiance du modèle, 0 à 1. */
  confidence: number;
  /** Vue de chaque photo, même ordre que indices. */
  views: PhotoView[];
  /** Rotation proposée pour chaque photo, même ordre que indices. */
  rotations?: Rotation[];
  /** Remarques sur ce groupe (photo réattribuée, vêtement revu plus loin…). */
  warnings: string[];
  /** Numéro donné par l'IA : le même numéro plus loin désigne le même vêtement. */
  garment?: number;
  /** Autre numéro qui pourrait bien être le même vêtement (plié puis déplié), d'après l'IA. */
  maybeSameAs?: number | null;
}

export interface VisionResponse {
  segments: VisionSegment[];
  /** Photos qui ne montrent aucun vêtement (sol, flou, doigt…) : proposées à la corbeille. */
  offTopic: number[];
}

export type VisionErrorCode = "non_configure" | "non_connecte" | "trop_de_photos" | "erreur_modele" | "requete_invalide" | "limite";
