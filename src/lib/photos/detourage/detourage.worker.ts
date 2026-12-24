/// <reference lib="webworker" />
import * as ort from "onnxruntime-web/wasm";
import { cadreDe, credible, nettoyer, opacite, reunir, type Cadre, type Masque } from "./masque";

/**
 * Détoure un vêtement, dans un fil à part pour ne pas figer la page.
 * Deux passages du modèle : la photo entière pour trouver le vêtement, puis de près pour le bord.
 */
export type Demande = { id: number; photo: Blob };
export type Reponse = { id: number; decoupe?: Blob; erreur?: "illisible" | "format" | "rien" };

const COTE = 320;
const SORTIE = 1000;
const MARGE = 44;
const MOYENNE = [0.485, 0.456, 0.406];
const ECART = [0.229, 0.224, 0.225];

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = `${self.location.origin}/detourage/`;
let session: Promise<ort.InferenceSession> | null = null;
const charger = () => (session ??= ort.InferenceSession.create(`${self.location.origin}/detourage/u2netp.onnx`, { executionProviders: ["wasm"] }));

function toile(w: number, h: number) {
  const c = new OffscreenCanvas(w, h);
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.imageSmoothingQuality = "high";
  return { c, x };
}

async function passer(s: ort.InferenceSession, photo: ImageBitmap, cadre: Cadre): Promise<Masque> {
  const { x } = toile(COTE, COTE);
  x.drawImage(photo, cadre.x * photo.width, cadre.y * photo.height, cadre.w * photo.width, cadre.h * photo.height, 0, 0, COTE, COTE);
  const px = x.getImageData(0, 0, COTE, COTE).data;
  let max = 1;
  for (let i = 0; i < px.length; i++) if (i % 4 < 3 && px[i] > max) max = px[i];
  const n = COTE * COTE;
  const entree = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) entree[k * n + i] = (px[i * 4 + k] / max - MOYENNE[k]) / ECART[k];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", entree, [1, 3, COTE, COTE]) });
  const v = Float32Array.from(out[s.outputNames[0]].data as Float32Array);
  let bas = Infinity;
  let haut = -Infinity;
  for (const a of v) {
    if (a < bas) bas = a;
    if (a > haut) haut = a;
  }
  for (let i = 0; i < v.length; i++) v[i] = (v[i] - bas) / (haut - bas + 1e-6);
  return { w: COTE, h: COTE, v };
}

async function detourer(blob: Blob): Promise<Omit<Reponse, "id">> {
  const photo = await createImageBitmap(blob).catch(() => null);
  if (!photo) return { erreur: "illisible" };
  try {
    const s = await charger();
    const entier = await passer(s, photo, { x: 0, y: 0, w: 1, h: 1 });
    const cadre = cadreDe(entier, 0.4, 0.1);
    if (!cadre) return { erreur: "rien" };
    const proche = await passer(s, photo, cadre);
    // Le tri des morceaux se fait sur une grille moyenne, largement assez fine et bien plus rapide.
    const g = 480 / Math.max(photo.width, photo.height);
    const brut = reunir(entier, proche, cadre, Math.max(1, Math.round(photo.width * g)), Math.max(1, Math.round(photo.height * g)));
    const { masque, part } = nettoyer(brut);
    if (!credible(part)) return { erreur: "rien" };
    const vu = cadreDe(masque, 0.4, 0.004)!;

    const e = Math.min(1.6, SORTIE / Math.max(vu.w * photo.width, vu.h * photo.height));
    const w = Math.max(1, Math.round(vu.w * photo.width * e));
    const h = Math.max(1, Math.round(vu.h * photo.height * e));
    // Le bord est lissé par le navigateur : le masque moyen est agrandi comme une image.
    const petit = toile(masque.w, masque.h);
    const gris = petit.x.createImageData(masque.w, masque.h);
    for (let i = 0; i < masque.v.length; i++) gris.data[i * 4 + 3] = masque.v[i] * 255;
    petit.x.putImageData(gris, 0, 0);
    const voile = toile(w, h);
    voile.x.drawImage(petit.c, vu.x * masque.w, vu.y * masque.h, vu.w * masque.w, vu.h * masque.h, 0, 0, w, h);
    const a = voile.x.getImageData(0, 0, w, h).data;
    const image = toile(w, h);
    image.x.drawImage(photo, vu.x * photo.width, vu.y * photo.height, vu.w * photo.width, vu.h * photo.height, 0, 0, w, h);
    const px = image.x.getImageData(0, 0, w, h);

    // Un vêtement presque noir perd ses plis sur un aplat : on l'éclaircit un peu, à l'écran seulement.
    let somme = 0;
    let nb = 0;
    for (let i = 0; i < a.length; i += 4)
      if (a[i + 3] > 160) {
        somme += px.data[i] * 0.3 + px.data[i + 1] * 0.59 + px.data[i + 2] * 0.11;
        nb++;
      }
    const clarte = nb ? somme / nb / 255 : 1;
    const gamma = clarte < 0.32 ? 0.78 + clarte * 0.68 : 1;
    const courbe = Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * (i / 255) ** gamma);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4 + 3;
        // Un point rogné tout autour : plus de liseré de mur.
        let m = a[i];
        if (x > 0) m = Math.min(m, a[i - 4]);
        if (x < w - 1) m = Math.min(m, a[i + 4]);
        if (y > 0) m = Math.min(m, a[i - w * 4]);
        if (y < h - 1) m = Math.min(m, a[i + w * 4]);
        px.data[i] = opacite(m / 255) * 255;
        for (let k = 1; k < 4; k++) px.data[i - k] = courbe[px.data[i - k]];
      }
    const sortie = toile(w + MARGE * 2, h + MARGE * 2);
    sortie.x.putImageData(px, MARGE, MARGE);
    const decoupe = await sortie.c.convertToBlob({ type: "image/webp", quality: 0.86 });
    return decoupe.type === "image/webp" ? { decoupe } : { erreur: "format" };
  } finally {
    photo.close();
  }
}

let file: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent<Demande>) => {
  file = file.then(async () => {
    const r = await detourer(e.data.photo).catch((): Omit<Reponse, "id"> => ({ erreur: "illisible" }));
    self.postMessage({ id: e.data.id, ...r } satisfies Reponse);
  });
};
