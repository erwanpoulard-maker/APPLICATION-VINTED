import { parseEurosToCents } from "@/lib/money";

/**
 * Message reçu d'un acheteur → de quoi il parle, et quelle réponse toute
 * prête proposer. Que des règles, aucune IA : c'est instantané et gratuit.
 * Vendia ne lit pas Vinted : l'utilisateur colle le message lui-même, puis
 * copie la réponse et l'envoie lui-même.
 */

/** Ce dont parle l'acheteur. « prix » = négociation, les autres = une réponse toute prête. */
export type Intent =
  | "prix"
  | "lot"
  | "mesures"
  | "taille"
  | "defauts"
  | "porte"
  | "authentique"
  | "dispo"
  | "envoi"
  | "reserver"
  | "echange"
  | "trop_petit"
  | "litige";

export const INTENT_LABELS: Record<Intent, string> = {
  prix: "Prix / négociation",
  lot: "Lot",
  mesures: "Mesures",
  taille: "Taille",
  defauts: "État / défauts",
  porte: "Photo portée",
  authentique: "Authenticité",
  dispo: "Disponibilité",
  envoi: "Envoi et délais",
  reserver: "Réservation",
  echange: "Échange",
  trop_petit: "Autre taille / couleur",
  litige: "Problème ou litige",
};

/** Ordre d'affichage quand on combine plusieurs réponses. */
const ORDER: Intent[] = ["litige", "dispo", "authentique", "defauts", "taille", "mesures", "porte", "trop_petit", "lot", "prix", "reserver", "echange", "envoi"];

/** Minuscules, sans accents, apostrophes droites : « Ça taille grand ? » → « ca taille grand ? ». */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`´]/g, "'")
    .replace(/\s+/g, " ");
}

// Chaque règle : motif (texte normalisé) + poids. Les motifs restent simples et lisibles.
const RULES: Record<Intent, [RegExp, number][]> = {
  litige: [
    [/\b(pas|jamais|toujours pas) (encore )?(recu|arrive|livre)/, 3],
    [/\bcolis (perdu|abime|vide|ouvert|bloque)/, 3],
    [/\b(rembours|litige|arnaque|escroc|reclamation)/, 3],
    [/\b(pas|non) conforme|ne correspond pas|rien a voir avec/, 3],
    [/\b(faire|demander|ouvrir) un retour|\bretourner l'article|\bje (veux|voudrais|souhaite) (le |la )?(rendre|retourner)/, 3],
    [/\b(j'ai recu|recu l'article|recu le colis|a la reception)/, 1.5],
    [/\b(probleme|souci)\b/, 1],
    [/\b(dechire|trou|tache|abime|casse)s?\b.*\b(recu|reception)|\b(recu|reception)\b.*\b(dechire|trou|tache|abime|casse)/, 2],
  ],
  prix: [
    [/\d+(?:[.,]\d{1,2})? ?(€|e\b|eur|euros?\b|balles)/, 3],
    [/\b(dernier prix|meilleur prix|prix mini|moins cher|baisser|baisse[rz]? le prix|negoci|petit geste|geste commercial)/, 3],
    [/\b(offre|proposition|propose|faire a|faire pour|le faire a|laisser a|me le faire)/, 2],
    [/\bprix\b/, 1.5],
    [/\b(a|pour) \d{1,3}(?:[.,]\d{1,2})?\s*\?/, 2],
  ],
  lot: [
    [/\blots?\b/, 3],
    [/\b(plusieurs articles|les deux|les 2|les trois|les 3|ensemble|avec (l'autre|un autre|celui|celle)|d'autres articles|autres articles)/, 2],
  ],
  mesures: [
    [/\bmesures?\b|\bmesurer\b|dimensions?/, 3],
    [/\b(longueur|largeur|aisselle|tour de (taille|poitrine|hanche)|entrejambe|epaule|manches?)\b/, 2.5],
    [/\b\d+ ?cm\b|\bcentimetres?\b/, 1],
  ],
  taille: [
    [/\b(taille|tailler?) (comment|grand|petit|normal|bien|large|serre|ajuste|juste)/, 3],
    [/\b(ca|il|elle) (taille|taillent)\b/, 3],
    [/\bquelle taille\b|\bje fais (du|un|une|une taille)\b|\bje porte (du|un|une)\b|\bcorrespond a (un|une|du)\b|\b(ca|il|elle) (irait|ira|va) a\b/, 2.5],
    [/\btaille\b/, 1],
  ],
  defauts: [
    [/\bdefauts?\b|\bimperfections?\b/, 3],
    [/\b(quel|son|l'|en quel|bon|tres bon) ?etat\b/, 2],
    [/\b(taches?|trous?|bouloch|usure|use|accroc|decolor|delave)/, 1.5],
  ],
  porte: [
    [/\b(photos? portee?s?|portee?|sur (vous|toi|quelqu'un|un mannequin|une personne))\b/, 3],
  ],
  authentique: [
    [/\b(authentique|vrai|original|originale|fake|faux|contrefa|copie|replique|certificat|facture|ticket)\b/, 3],
  ],
  dispo: [
    [/\b(dispo|disponible|toujours (en vente|la|a vendre)|encore (en vente|la|a vendre|dispo)|deja vendu|pas vendu)/, 3],
    [/\btoujours\s*\?/, 2],
  ],
  envoi: [
    [/\b(envoi|envoie[sz]?|envoyer|envoyez|expedi|expedie[rz]?|livraison|livrer|delai|recevoir|deposer|depot|mondial relay|relais|colissimo|chronopost|ups|vinted go)/, 2.5],
    [/\bquand\b/, 1],
  ],
  reserver: [
    [/\b(reserve[rz]?|reservation|mettre de cote|garder pour moi|me le garder|me la garder|bloquer)/, 3],
  ],
  echange: [
    [/\b(echange|echanger|troc|troquer)/, 3],
  ],
  trop_petit: [
    [/\b(autre taille|autres tailles|taille au[- ]dessus|taille en[- ]dessous|plus grand|plus petit|en (xs|s|m|l|xl|xxl)\b|autre couleur|autres couleurs|en (bleu|noir|blanc|rouge|vert|gris|beige|marron|rose))/, 3],
    [/\b(trop petit|trop grand|trop court|trop long)/, 2.5],
  ],
};

export interface Detected {
  intent: Intent;
  score: number;
}

/** Ce dont parle le message, du plus probable au moins probable (vide si rien de reconnu). */
export function detectIntents(text: string): Detected[] {
  const t = normalize(text);
  if (!t.trim()) return [];
  const found: Detected[] = [];
  for (const intent of Object.keys(RULES) as Intent[]) {
    const score = RULES[intent].reduce((s, [re, w]) => s + (re.test(t) ? w : 0), 0);
    if (score >= 2) found.push({ intent, score });
  }
  // Un litige l'emporte sur le reste : on répond d'abord au problème.
  const litige = found.find((f) => f.intent === "litige");
  if (litige && litige.score >= 3) return [litige];
  // « Trop petit pour moi » parle d'une autre taille, pas du guide des tailles.
  if (found.some((f) => f.intent === "trop_petit")) {
    const i = found.findIndex((f) => f.intent === "taille");
    if (i >= 0 && found[i].score < 3) found.splice(i, 1);
  }
  // Un lot avec un montant reste un lot (la remise lot passe d'abord).
  if (found.some((f) => f.intent === "lot") && found.some((f) => f.intent === "prix")) {
    found.find((f) => f.intent === "lot")!.score += 1;
  }
  // « Délai » d'un problème déjà reçu n'est pas une question d'envoi.
  if (litige) {
    const i = found.findIndex((f) => f.intent === "envoi");
    if (i >= 0) found.splice(i, 1);
  }
  return found.sort((a, b) => b.score - a.score || ORDER.indexOf(a.intent) - ORDER.indexOf(b.intent)).slice(0, 3);
}

/** Montant proposé dans le message (« tu me le fais à 15 ? », « 12,50€ »), en centimes. */
export function extractOffer(text: string): number | null {
  const t = normalize(text);
  const patterns = [
    /(\d{1,4}(?:[.,]\d{1,2})?) ?(?:€|e\b|eur\b|euros?\b|balles\b)/,
    /\b(?:a|pour|de|propose|offre|faire|mets?|met) (\d{1,4}(?:[.,]\d{1,2})?)\b(?! ?(?:cm|ans?|jours?|articles?|pieces?|h\b|heures?|%))/,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (!m) continue;
    const cents = parseEurosToCents(m[1]);
    if (cents != null && cents >= 100 && cents <= 500_000) return cents;
  }
  return null;
}

// ---------- Trouver l'article dont parle le message ----------

export interface PickableItem {
  code: string;
  title: string | null;
  brand: string | null;
  size: string | null;
}

const STOP = new Set(["taille", "pour", "avec", "sans", "tres", "bon", "etat", "de", "la", "le", "les", "des", "du", "en", "et", "un", "une", "homme", "femme", "vintage"]);

const words = (s: string) =>
  normalize(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));

/**
 * Articles dont le message parle sans doute, du plus probable au moins
 * probable. Le numéro (« A-0003 ») gagne toujours ; sinon marque et mots du titre.
 */
/** Article dont le numéro est écrit dans le message (« A-0003 », « a0003 »). */
export function itemNamedIn<T extends PickableItem>(text: string, items: T[]): T | null {
  const t = normalize(text);
  return items.find((i) => new RegExp(`\\b${normalize(i.code).replace(/[-\s]/g, "[-\\s]?")}\\b`).test(t)) ?? null;
}

export function guessItems(text: string, items: PickableItem[], max = 3): PickableItem[] {
  const named = itemNamedIn(text, items);
  if (named) return [named];
  const msg = new Set(words(text));
  if (!msg.size) return [];
  const scored = items
    .map((i) => {
      let score = 0;
      if (i.brand && words(i.brand).some((w) => msg.has(w))) score += 3;
      for (const w of new Set(words(i.title ?? ""))) if (msg.has(w)) score += 1;
      return { i, score };
    })
    .filter((s) => s.score >= 2)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((s) => s.i);
}

// ---------- Assembler et ajuster la réponse ----------

const HELLO = /^(bonjour|bonsoir|salut|hello|coucou)\s*[,!]?\s*/i;

/** Plusieurs réponses en une seule : un seul « Bonjour », pas de répétition. */
export function combineReplies(parts: string[]): string {
  const clean = parts.map((p) => p.trim()).filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  clean.forEach((p, i) => {
    const body = i === 0 ? p : p.replace(HELLO, "").replace(/^\p{Ll}/u, (c) => c.toUpperCase());
    if (!body || seen.has(body)) return;
    seen.add(body);
    out.push(body);
  });
  return out.join("\n");
}

export interface Tone {
  /** Vouvoyer au lieu de tutoyer. */
  vous: boolean;
  /** « merci pour ton message » après le bonjour. */
  merci: boolean;
  /** En pleine conversation : pas de « Bonjour » à chaque message. */
  sansBonjour: boolean;
  /** Retirer les émojis. */
  sansEmoji: boolean;
}

export const NO_TONE: Tone = { vous: false, merci: false, sansBonjour: false, sansEmoji: false };

// Tutoiement → vouvoiement, pour les phrases des réponses toutes prêtes.
// L'utilisateur relit toujours avant d'envoyer, et peut corriger dans la case.
const TU_VOUS: [RegExp, string][] = [
  [/\bn[’']hésite pas\b/gi, "n’hésitez pas"],
  [/\bajoute\b/gi, "ajoutez"],
  [/\bfais-moi\b/gi, "faites-moi"],
  [/\bdis-moi\b/gi, "dites-moi"],
  [/\bregarde\b/gi, "regardez"],
  [/\bpréviens-moi\b/gi, "prévenez-moi"],
  [/\btu as\b/gi, "vous avez"],
  [/\btu es\b/gi, "vous êtes"],
  [/\btu veux\b/gi, "vous voulez"],
  [/\btu peux\b/gi, "vous pouvez"],
  [/\btu fais\b/gi, "vous faites"],
  [/\btu dois\b/gi, "vous devez"],
  [/\btu vas\b/gi, "vous allez"],
  [/\btu (\p{L}{3,})es\b/giu, "vous $1ez"],
  [/\btu (\p{L}{3,})e\b/giu, "vous $1ez"],
  [/\btu\b/gi, "vous"],
  [/\bt[’'](?=\p{L})/giu, "vous "],
  [/\bte\b/gi, "vous"],
  [/\btoi\b/gi, "vous"],
  [/\bton\b/gi, "votre"],
  [/\bta\b/gi, "votre"],
  [/\btes\b/gi, "vos"],
];

function keepCase(src: string, out: string) {
  return /^\p{Lu}/u.test(src) ? out.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : out;
}

export function toVous(text: string): string {
  return TU_VOUS.reduce(
    (s, [re, to]) =>
      s.replace(re, (match: string, ...rest: unknown[]) => {
        const groups = rest.slice(0, -2) as string[];
        return keepCase(match, to.replace(/\$(\d)/g, (_m, n: string) => groups[Number(n) - 1] ?? ""));
      }),
    text,
  );
}

const EMOJI = /\s*(?:\p{Extended_Pictographic}|\u{FE0F}|\u{200D})+/gu;

/** Applique les réglages de ton à une réponse (le litige reste au vouvoiement). */
export function applyTone(text: string, tone: Tone): string {
  let s = text;
  if (tone.vous) s = toVous(s);
  if (tone.merci && !/merci pour (ton|votre) message/i.test(s)) {
    const thanks = tone.vous || /\bvous\b|\bvotre\b|\bvos\b/i.test(s) ? "merci pour votre message" : "merci pour ton message";
    const rest = s.replace(HELLO, "").replace(/^\p{Ll}/u, (c) => c.toUpperCase());
    const hello = s.match(HELLO)?.[0].replace(/[\s,!]+$/, "");
    s = hello ? `${hello}, ${thanks} ! ${rest}` : `${thanks.replace(/^m/, "M")} ! ${rest}`;
  }
  if (tone.sansBonjour) s = s.replace(HELLO, "").replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  if (tone.sansEmoji) s = s.replace(EMOJI, "");
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t]{2,}/g, " ").trim())
    .join("\n")
    .trim();
}
