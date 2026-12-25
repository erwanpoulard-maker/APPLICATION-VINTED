/**
 * Décodage des photos dans le navigateur et création des versions réduites.
 *
 * - HEIC : Chrome et Edge sous Windows ne savent pas l'afficher. On essaie
 *   d'abord le décodeur du navigateur (Safari, JPEG, PNG), puis libheif
 *   (WebAssembly, chargé seulement quand une photo HEIC arrive).
 * - Les EXIF sont lues AVANT, sur le fichier d'origine (voir exif-read.ts).
 *   Les versions réduites n'ont plus aucune métadonnée : ni date, ni GPS.
 * - WebP de préférence. Safari (donc tout navigateur d'iPhone) ne sait pas
 *   en créer : il rend alors un PNG énorme. Dans ce cas on passe en JPEG,
 *   un peu plus lourd que le WebP mais dix fois plus léger que le PNG.
 */

export interface PhotoVersions {
  /** JPEG 768 px : envoyé à la reconnaissance visuelle. */
  analysis: Blob;
  /** WebP 1600 px q0,82 (JPEG sur iPhone) : version affichée et envoyée en ligne. */
  display: Blob;
  /** WebP 400 px (JPEG sur iPhone) : vignette, conservée pour toujours. */
  thumb: Blob;
  width: number;
  height: number;
}

const HEIC = /\.(heic|heif)$/i;

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch (nativeError) {
    if (!HEIC.test(file.name) && !/hei[cf]/i.test(file.type)) throw nativeError;
    // Version sans « eval » : la seule que la protection des pages (src/lib/security/headers.ts) laisse passer.
    const { heicTo } = await import("heic-to/csp");
    return heicTo({ blob: file, type: "bitmap" });
  }
}

function scaled(bitmap: ImageBitmap, maxSide: number) {
  const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  return { w: Math.max(1, Math.round(bitmap.width * ratio)), h: Math.max(1, Math.round(bitmap.height * ratio)) };
}

export type PhotoType = "image/webp" | "image/jpeg";

/**
 * Image du canvas au format demandé. WebP refusé par le navigateur (Safari,
 * iPhone) : JPEG à la place, jamais le PNG que Safari renverrait.
 */
export async function canvasToPhoto(canvas: HTMLCanvasElement, type: PhotoType, quality: number): Promise<Blob> {
  const once = (t: PhotoType) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, t, quality));
  let blob = await once(type);
  if (type === "image/webp" && blob?.type !== "image/webp") blob = await once("image/jpeg");
  if (!blob || (blob.type !== "image/webp" && blob.type !== "image/jpeg")) throw new Error("Encodage impossible");
  return blob;
}

/** Extension du fichier en ligne selon le format réellement produit. */
export function photoExtension(blob: Blob): "webp" | "jpg" {
  return blob.type === "image/webp" ? "webp" : "jpg";
}

async function encode(bitmap: ImageBitmap, maxSide: number, type: PhotoType, quality: number): Promise<Blob> {
  const { w, h } = scaled(bitmap, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  return canvasToPhoto(canvas, type, quality);
}

export async function makeVersions(file: File): Promise<PhotoVersions> {
  const bitmap = await decode(file);
  try {
    const [analysis, display, thumb] = [
      await encode(bitmap, 768, "image/jpeg", 0.8),
      await encode(bitmap, 1600, "image/webp", 0.82),
      await encode(bitmap, 400, "image/webp", 0.75),
    ];
    return { analysis, display, thumb, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}

/** Version réduite d'une image déjà décodable (JPEG, WebP) : pour comparer des vêtements à moindre poids. */
export async function shrinkToJpeg(blob: Blob, maxSide: number, quality = 0.7): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    return await encode(bitmap, maxSide, "image/jpeg", quality);
  } finally {
    bitmap.close();
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Tourne une image d'un quart de tour (ou plus) dans le sens des aiguilles d'une montre. */
export async function rotateBlob(blob: Blob, degrees: 90 | 180 | 270, type: PhotoType, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const sideways = degrees !== 180;
    const canvas = document.createElement("canvas");
    canvas.width = sideways ? bitmap.height : bitmap.width;
    canvas.height = sideways ? bitmap.width : bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponible");
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((degrees * Math.PI) / 180);
    ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    return await canvasToPhoto(canvas, type, quality);
  } finally {
    bitmap.close();
  }
}

export async function rotateVersions(v: PhotoVersions, degrees: 90 | 180 | 270): Promise<PhotoVersions> {
  const [analysis, display, thumb] = await Promise.all([
    rotateBlob(v.analysis, degrees, "image/jpeg", 0.85),
    rotateBlob(v.display, degrees, "image/webp", 0.85),
    rotateBlob(v.thumb, degrees, "image/webp", 0.8),
  ]);
  const sideways = degrees !== 180;
  return { analysis, display, thumb, width: sideways ? v.height : v.width, height: sideways ? v.width : v.height };
}
