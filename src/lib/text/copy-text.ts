/**
 * Copie un texte dans le presse-papier, pour de vrai : l'API moderne
 * d'abord, puis l'ancienne méthode (vieux Safari, page pas au premier plan).
 * Renvoie false si rien n'a marché, pour le dire à l'utilisateur.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // on essaie l'autre méthode
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
