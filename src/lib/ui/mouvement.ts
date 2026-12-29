/** Vrai si l'appareil (ou Vendia) demande moins d'animations. À n'appeler que dans le navigateur. */
export function calme(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
}
