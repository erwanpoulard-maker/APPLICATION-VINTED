import ExifReader from "exifreader";
import type { RawExifDates } from "./exif-date";

/**
 * Lecture EXIF dans le navigateur, AVANT toute compression.
 *
 * Bibliothèque : ExifReader. exifr, prévue au départ, refuse 3 des 5 photos
 * HEIC de l'iPhone 17 Pro testées (en-tête « ftyp » plus long que ce qu'elle
 * accepte). ExifReader les lit toutes.
 *
 * On ne garde que les champs utiles : jamais la position GPS.
 */
const KEPT_TAGS = [
  "DateTimeOriginal",
  "SubSecTimeOriginal",
  "OffsetTimeOriginal",
  "DateTimeDigitized",
  "SubSecTimeDigitized",
  "OffsetTimeDigitized",
  "Make",
  "Model",
] as const satisfies readonly (keyof RawExifDates)[];

type Tags = Record<string, { value?: unknown; description?: string } | undefined>;

export function pickRawExif(tags: Tags): RawExifDates {
  const out: RawExifDates = {};
  for (const key of KEPT_TAGS) {
    const tag = tags[key];
    if (!tag) continue;
    const text = typeof tag.description === "string" ? tag.description : Array.isArray(tag.value) ? String(tag.value[0]) : undefined;
    if (text != null && text.trim() !== "") out[key] = text.trim();
  }
  return out;
}

export async function readRawExif(data: ArrayBuffer): Promise<RawExifDates> {
  try {
    const tags = ExifReader.load(data, { expanded: false }) as unknown as Tags;
    return pickRawExif(tags);
  } catch {
    // Fichier sans EXIF (capture d'écran, PNG…) : la photo sera signalée « sans date ».
    return {};
  }
}

/** Empreinte SHA-256 du fichier original, pour refuser les doublons exacts. */
export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
