/**
 * Retire d'une phrase de présentation les formules qui « vendent » au lieu de
 * décrire (« facile à porter au quotidien », « idéal pour l'été »…).
 * L'utilisateur veut une description sobre : l'article, ses détails, ses
 * défauts, rien d'autre. Filet de sécurité derrière la consigne donnée à l'IA,
 * appliqué aussi aux phrases déjà enregistrées.
 */

const FILLER =
  /facile[s]? (?:à|a) (?:porter|associer|assortir|vivre)|au quotidien|tous les jours|id[ée]ale?s? (?:pour|en|au|à)|parfaite?s? (?:pour|en|au|à)|se marie|s['’]associe|(?:à|a) porter (?:partout|en toute occasion)|toutes les occasions|intemporel|incontournable|tendance|indispensable|iconique|coup de c(?:œ|oe)ur|magnifique|sublime|superbe|confortable|agr[ée]able (?:à|a) porter|pour un look|style d[ée]contract[ée]|apporte une touche|vous (?:accompagner|séduire)|à adopter|must[- ]have/i;

function clean(clause: string): string | null {
  if (!FILLER.test(clause)) return clause;
  // « léger et facile à porter » : on garde « léger ».
  const kept = clause.split(/\s+et\s+/).filter((p) => !FILLER.test(p));
  return kept.length ? kept.join(" et ") : null;
}

export function stripFiller(text: string | null | undefined): string | null {
  if (!text) return text ?? null;
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => {
      const body = sentence.replace(/[.!?…]+$/, "").trim();
      if (!body) return null;
      const parts = body.split(/\s*,\s*/).map(clean).filter((p): p is string => !!p && !!p.trim());
      if (!parts.length) return null;
      let out = parts.join(", ").replace(/\s+(?:et|,)\s*$/, "").trim();
      // Une phrase réduite à un fragment sans majuscule garde sa forme de phrase.
      out = out.charAt(0).toUpperCase() + out.slice(1);
      return `${out}.`;
    })
    .filter(Boolean);
  const result = sentences.join(" ").trim();
  return result || null;
}
