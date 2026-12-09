/**
 * Décodage des photos dans le navigateur et création des versions réduites.
 *
 * - HEIC : Chrome et Edge sous Windows ne savent pas l'afficher. On essaie
 *   d'abord le décodeur du navigateur (Safari, JPEG, PNG), puis libheif
 *   (WebAssembly, chargé seulement quand une photo HEIC arrive).
 * - Les EXIF sont lues AVANT, sur le fichier d'origine (voir exif-read.ts).
 *   Les versions réduites n'ont plus aucune métadonnée : ni date, ni GPS.
 */

export interface PhotoVersions {
  /** JPEG 768 px : envoyé à la reconnaissance visuelle. */
  analysis: Blob;
  /** WebP 1600 px q0,82 : version affichée et envoyée en ligne. */
  display: Blob;
  /** WebP 400 px : vignette, conservée pour toujours. */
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
    const { heicTo } = await import("heic-to");
    return heicTo({ blob: file, type: "bitmap" });
  }
}

function scaled(bitmap: ImageBitmap, maxSide: number) {
  const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  return { w: Math.max(1, Math.round(bitmap.width * ratio)), h: Math.max(1, Math.round(bitmap.height * ratio)) };
}

async function encode(bitmap: ImageBitmap, maxSide: number, type: "image/webp" | "image/jpeg", quality: number): Promise<Blob> {
  const { w, h } = scaled(bitmap, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error("Encodage impossible");
  return blob;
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

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
