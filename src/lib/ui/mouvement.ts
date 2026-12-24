/** Vrai si l'appareil (ou Vendia) demande moins d'animations. À n'appeler que dans le navigateur. */
export function calme(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
}
export const telephone = () => matchMedia("(max-width: 767px)").matches;
export const borne = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
