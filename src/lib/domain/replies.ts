/**
 * Réponses toutes prêtes aux acheteurs. Vendia remplit les trous avec la fiche
 * de l'article ; l'utilisateur copie, relit et envoie lui-même sur Vinted.
 * Rien n'est envoyé automatiquement, et aucune variante n'est tirée au hasard
 * « pour paraître humain » : c'est lui qui écrit, avec ses phrases.
 */

export interface ReplyTemplate {
  key: string;
  label: string;
  body: string;
  uses?: number;
  sales?: number;
}

/** Réponses de départ, modifiables dans « Messages ». Sobres, au tutoiement ; le vouvoiement est gardé pour les litiges. */
export const DEFAULT_REPLIES: ReplyTemplate[] = [
  {
    key: "dispo",
    label: "Toujours disponible ?",
    body: "Bonjour, oui il est toujours disponible 🙂 Je peux l’envoyer {jour_envoi}.",
  },
  {
    key: "mesures",
    label: "Les mesures ?",
    body: "Bonjour, {mesures?voici les mesures à plat :\n}{mesures}{!mesures?je le mesure et je reviens vers toi très vite.}",
  },
  {
    key: "defauts",
    label: "Des défauts ?",
    body: "Bonjour, {defauts?oui, à noter : }{defauts}{defauts?. C’est visible sur les photos.}{sans_defaut} N’hésite pas si tu veux une photo d’un détail.",
  },
  {
    key: "taille",
    label: "Il taille comment ?",
    body: "Bonjour, c’est une taille {taille}.{mesures? Voici les mesures à plat pour comparer avec un de tes vêtements :\n}{mesures}",
  },
  {
    key: "porte",
    label: "Une photo portée ?",
    body: "Bonjour, je ne fais pas de photo portée, désolé. {mesures?Pour t’aider, voici les mesures à plat :\n}{mesures}{!mesures?Je peux te donner les mesures si tu veux.}",
  },
  {
    key: "authentique",
    label: "C’est un vrai ?",
    body: "Bonjour, oui c’est un authentique{marque? }{marque}, l’étiquette est sur les photos. Je peux t’en envoyer une de plus près si tu veux.",
  },
  {
    key: "envoi",
    label: "Quand l’envoyez-vous ?",
    body: "Bonjour, je l’envoie {jour_envoi}, emballé avec soin 📦",
  },
  {
    key: "trop_petit",
    label: "Trop petit / autre couleur",
    body: "{similaires}{!similaires?Bonjour, je n’ai pas d’autre taille pour le moment, désolé. Je te préviens si j’en trouve une.}",
  },
  {
    key: "lot",
    label: "Une remise sur un lot ?",
    body: "Bonjour, oui avec plaisir. {remise_lot}{remise_lot? }Ajoute les articles au lot, et fais-moi une offre si tu veux.",
  },
  {
    key: "echange",
    label: "Un échange ?",
    body: "Bonjour, je ne fais pas d’échange, seulement de la vente. Merci quand même 🙂",
  },
  {
    key: "reserver",
    label: "Vous pouvez me le réserver ?",
    body: "Bonjour, je préfère ne pas réserver, mais il est disponible tout de suite : premier qui l’achète l’emporte 🙂",
  },
  {
    key: "relance",
    label: "Relance (offre sans réponse)",
    body: "Bonjour, je reviens vers toi : mon offre tient toujours si l’article t’intéresse 🙂",
  },
  {
    key: "litige",
    label: "Problème ou litige (vouvoiement)",
    body: "Bonjour, je suis désolé pour ce souci. Pouvez-vous m’envoyer une photo du problème ? Je regarde avec vous la meilleure solution, et si besoin nous passons par l’assistance Vinted pour le retour.",
  },
];

/** Étapes après la vente, dans l'ordre. Jamais de demande d'avis après un litige. */
export const AFTERSALE_STEPS: { key: string; label: string; when: "vendu" | "expedie" | "apres"; body: string }[] = [
  {
    key: "merci",
    label: "Merci, je prépare le colis",
    when: "vendu",
    body: "Merci pour ton achat ! Je prépare le colis et je l’envoie {jour_envoi}.",
  },
  {
    key: "depose",
    label: "Colis déposé",
    when: "expedie",
    body: "Bonjour, ton colis est déposé, tu peux le suivre depuis Vinted. Bonne journée !",
  },
  {
    key: "avis",
    label: "Pensez à laisser un avis",
    when: "apres",
    body: "Bonjour, j’espère que l’article te plaît ! Si tout va bien, un petit avis m’aiderait beaucoup. Merci 🙂",
  },
];

const DEFAULT_KEYS = new Set([...DEFAULT_REPLIES.map((r) => r.key), ...AFTERSALE_STEPS.map((s) => `apres_${s.key}`)]);

/** Liste complète : les réponses enregistrées remplacent celles de départ, les personnelles s'ajoutent. */
export function mergeReplies(stored: ReplyTemplate[]): ReplyTemplate[] {
  // Une ligne au texte vide ne sert qu'aux compteurs : le texte de départ reste utilisé.
  const byKey = new Map(stored.filter((r) => r.body.trim() || !DEFAULT_KEYS.has(r.key)).map((r) => [r.key, r]));
  const counters = new Map(stored.map((r) => [r.key, { uses: r.uses, sales: r.sales }]));
  const base = [...DEFAULT_REPLIES, ...AFTERSALE_STEPS.map((s) => ({ key: `apres_${s.key}`, label: s.label, body: s.body }))].map((d) => ({
    ...d,
    ...counters.get(d.key),
    ...byKey.get(d.key),
  }));
  const extra = stored.filter((r) => !base.some((b) => b.key === r.key) && r.body.trim());
  return [...base, ...extra];
}

export const isAftersaleKey = (key: string) => key.startsWith("apres_");

// ---------- Jour d'envoi ----------

const NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

function local(ms: number, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), hm: `${p.hour}:${p.minute}` };
}

/**
 * « aujourd'hui », « demain » ou « lundi » : prochain jour de dépôt.
 * Après l'heure limite, aujourd'hui ne compte plus.
 */
export function nextShipDay(nowMs: number, days: number[], cutoff = "14:00", timeZone = "Europe/Paris"): string {
  if (!days.length) return "rapidement";
  const now = local(nowMs, timeZone);
  for (let i = 0; i < 8; i++) {
    const wd = (now.weekday + i) % 7;
    if (!days.includes(wd)) continue;
    if (i === 0 && now.hm >= cutoff) continue;
    return i === 0 ? "aujourd’hui" : i === 1 ? "demain" : NAMES[wd];
  }
  return "rapidement";
}

// ---------- Remises lot ----------

export interface BundleDiscount {
  min: number;
  percent: number;
}

export function parseBundleDiscounts(raw: unknown): BundleDiscount[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((r) => ({ min: Number((r as BundleDiscount)?.min), percent: Number((r as BundleDiscount)?.percent) }))
    .filter((r) => Number.isInteger(r.min) && r.min >= 2 && r.percent > 0 && r.percent <= 90)
    .sort((a, b) => a.min - b.min);
}

/** Remise Vinted applicable à un lot de n articles (la plus forte atteinte). */
export function bundlePercent(n: number, discounts: BundleDiscount[]): number {
  return discounts.filter((d) => n >= d.min).at(-1)?.percent ?? 0;
}

/** « -10 % dès 2 articles, -15 % dès 3 articles. » ou vide. */
export function bundleSentence(discounts: BundleDiscount[]): string {
  if (!discounts.length) return "";
  return `Vinted applique tout seul ${discounts.map((d) => `−${d.percent} % dès ${d.min} articles`).join(", ")}. `;
}

/** Champs propres aux réponses, en plus de ceux des modèles d'annonce. */
export const REPLY_FIELDS: { key: string; label: string }[] = [
  { key: "jour_envoi", label: "prochain jour de dépôt : « aujourd’hui », « demain », « lundi »" },
  { key: "prix", label: "prix affiché (« 25 € »)" },
  { key: "sans_defaut", label: "« aucun défaut, il est en très bon état. » quand aucun défaut n’est noté" },
  { key: "similaires", label: "articles semblables en vente, avec leur prix" },
  { key: "remise_lot", label: "vos remises lot Vinted, en une phrase" },
];

export function extraReplyValues(input: {
  nowMs: number;
  shippingDays: number[];
  cutoff: string;
  priceLabel: string | null;
  conditionLabel: string | null;
  hasDefects: boolean;
  similar: string | null;
  discounts: BundleDiscount[];
}) {
  return {
    jour_envoi: nextShipDay(input.nowMs, input.shippingDays, input.cutoff),
    prix: input.priceLabel,
    sans_defaut: input.hasDefects ? null : `aucun défaut, il est en ${(input.conditionLabel ?? "bon état").toLowerCase()}.`,
    similaires: input.similar,
    remise_lot: bundleSentence(input.discounts) || null,
  };
}
