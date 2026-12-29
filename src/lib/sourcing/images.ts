"use client";

/** Dessine une image à la bonne taille, sur fond blanc. */
async function dessiner(source: Blob, max: number): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(source).catch(() => {
    throw new Error("Cette image n’est pas lisible.");
  });
  const echelle = Math.min(1, max / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.max(1, Math.round(image.width * echelle));
  toile.height = Math.max(1, Math.round(image.height * echelle));
  const trait = toile.getContext("2d");
  if (!trait) throw new Error("Cette image n’est pas lisible.");
  trait.fillStyle = "#fff";
  trait.fillRect(0, 0, toile.width, toile.height);
  trait.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();
  return toile;
}

export const enJpeg = async (source: Blob, max: number) => (await dessiner(source, max)).toDataURL("image/jpeg", 0.9);

/** Le presse-papiers n'accepte que le PNG. */
export async function enPng(source: Blob, max: number): Promise<Blob> {
  const toile = await dessiner(source, max);
  return new Promise((oui, non) => toile.toBlob((b) => (b ? oui(b) : non(new Error("Cette image n’est pas lisible."))), "image/png"));
}
