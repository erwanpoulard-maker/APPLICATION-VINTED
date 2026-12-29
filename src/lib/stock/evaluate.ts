/**
 * Suivi du stock Temu : à partir de la page lue par l'extension, l'état de l'article pour
 * la taille (et la couleur) voulue, et les alertes à envoyer quand cet état change.
 *
 * Règles :
 *   - retiré   : la page du produit n'existe plus sur Temu ;
 *   - épuisé   : le produit n'est plus en vente, ou plus aucune variante n'est disponible ;
 *   - taille épuisée : le produit se vend encore, mais pas dans la taille voulue ;
 *   - presque épuisé : la taille voulue a 5 pièces ou moins (quand Temu donne le stock) ;
 *   - en stock : sinon.
 * Une alerte part seulement quand l'état change : jamais deux fois la même.
 * La même règle de taille est dans l'extension (extension/temu-parse.js), testée avec les mêmes cas.
 */

export type StockState = "inconnu" | "en_stock" | "stock_faible" | "taille_epuisee" | "epuise" | "retire";
/** Les trois derniers sont écrits par la base elle-même (vente, rappel, surveillance arrêtée). */
export type AlertKind = "taille_epuisee" | "epuise" | "retire" | "stock_faible" | "retour" | "prix" | "a_recommander" | "a_retirer" | "surveillance";
export type Problem = "verification" | "connexion" | "illisible" | "reseau";

/** Seuil « presque épuisé ». */
export const LOW_STOCK = 5;
/** Variation de prix qui mérite une alerte (dans Vendia seulement, pas sur le téléphone). */
export const PRICE_ALERT_SHARE = 0.2;

export interface Variant {
  specs: Record<string, string>;
  available: boolean;
  left: number | null;
  priceCents: number | null;
}

export type Page =
  | { ok: true; removed: boolean; available: boolean; goodsId: string | null; title: string | null; priceCents: number | null; variants: Variant[] }
  | { ok: false; problem: Problem };

export type ReadPage = Extract<Page, { ok: true }>;

/** Taille (et couleur) voulue : { "Taille": "M" }. La clé « * » cherche la valeur dans toutes les caractéristiques. */
export type Choice = Record<string, string>;

export function norm(s: string): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function simple(s: string): string {
  return norm(s)
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/^(taille|size|pointure)\s*:?\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** « M », « m », « M (38) » et « Taille M » désignent la même taille ; « L » et « XL » non. */
export function sameValue(a: string, b: string): boolean {
  return norm(a) === norm(b) || (simple(a) !== "" && simple(a) === simple(b));
}

export function cleanChoice(raw: unknown): Choice {
  const out: Choice = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 4)) {
    const key = String(k).trim().slice(0, 40);
    const value = typeof v === "string" ? v.trim().slice(0, 60) : "";
    if (key && value) out[key] = value;
  }
  return out;
}

/** La variante correspond-elle au choix ? Si Temu a renommé la caractéristique (« Size »), on cherche la valeur partout. */
export function variantMatches(specs: Record<string, string>, choice: Choice): boolean {
  const entries = Object.entries(specs);
  for (const [key, want] of Object.entries(choice)) {
    if (!want) continue;
    const named = key === "*" ? [] : entries.filter(([k]) => sameValue(k, key));
    const values = (named.length ? named : entries).map(([, v]) => v);
    if (!values.some((v) => sameValue(v, want))) return false;
  }
  return true;
}

/**
 * La taille de votre annonce (« M / 38 / 10 », « W32 - 42FR ») retrouvée parmi celles de la page Temu.
 * C'est elle qui est surveillée quand vous n'avez rien choisi.
 */
export function choixDeLAnnonce(page: ReadPage, taille: string | null | undefined): Choice | null {
  const ecrites = String(taille ?? "").split(/\/| - /).map((x) => x.trim()).filter(Boolean).slice(0, 2);
  const options = optionsOf(page.variants);
  for (const t of ecrites) {
    for (const o of options) {
      const v = o.values.find((x) => sameValue(x.value, t));
      if (v) return { [o.name]: v.value };
    }
  }
  return null;
}

export function choiceLabel(choice: Choice): string | null {
  const values = Object.values(choice).filter(Boolean);
  return values.length ? values.join(" · ") : null;
}

export interface Evaluation {
  state: Exclude<StockState, "inconnu">;
  /** Pièces restantes de la taille voulue (si Temu le dit). */
  left: number | null;
  /** Prix actuel le plus bas de la taille voulue. */
  priceCents: number | null;
}

const minOf = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.min(...v) : null;
};

export function evaluate(page: ReadPage, choice: Choice): Evaluation {
  if (page.removed) return { state: "retire", left: null, priceCents: null };
  const wanted = Object.values(choice).some(Boolean) && page.variants.some((v) => Object.keys(v.specs).length > 0);
  const pool = wanted ? page.variants.filter((v) => variantMatches(v.specs, choice)) : page.variants;
  const price = minOf(pool.map((v) => v.priceCents)) ?? page.priceCents;
  if (!page.available || (page.variants.length > 0 && !page.variants.some((v) => v.available))) return { state: "epuise", left: 0, priceCents: price };
  if (!page.variants.length) return { state: "en_stock", left: null, priceCents: page.priceCents };
  const available = pool.filter((v) => v.available);
  if (!available.length) return { state: "taille_epuisee", left: 0, priceCents: price };
  const lefts = available.map((v) => v.left);
  const left = lefts.every((l) => l != null) ? lefts.reduce<number>((a, b) => a + (b ?? 0), 0) : null;
  return { state: left != null && left <= LOW_STOCK ? "stock_faible" : "en_stock", left, priceCents: minOf(available.map((v) => v.priceCents)) ?? page.priceCents };
}

/** Plus c'est grave, plus le nombre est grand. */
const SEVERITY: Record<StockState, number> = { inconnu: -1, en_stock: 0, stock_faible: 1, taille_epuisee: 2, epuise: 3, retire: 4 };
const isOut = (s: StockState) => s === "taille_epuisee" || s === "epuise" || s === "retire";

export interface AlertDraft {
  kind: AlertKind;
  title: string;
  body: string;
}

/** Les alertes à envoyer quand on passe de l'état `prev` au nouvel état. */
export function alertsFor(
  prev: { state: StockState; priceCents: number | null },
  next: Evaluation,
  product: { title: string; choice: Choice; onSale?: number },
): AlertDraft[] {
  const name = `« ${product.title.trim().slice(0, 80)} »`;
  const size = choiceLabel(product.choice);
  // Votre annonce est en ligne : l'alerte mène droit au bouton qui la retire.
  const suite = product.onSale ? " Votre annonce Vinted est en ligne : touchez pour la retirer." : "";
  const out: AlertDraft[] = [];
  if (next.state !== prev.state) {
    if (isOut(next.state) && (!isOut(prev.state) || SEVERITY[next.state] > SEVERITY[prev.state])) {
      if (next.state === "taille_epuisee")
        out.push({ kind: "taille_epuisee", title: `Plus en stock${size ? ` en ${size}` : ""}`, body: `${name} n’est plus disponible${size ? ` en ${size}` : ""} sur Temu.${suite || " Choisissez une autre taille ou un autre objet."}` });
      else if (next.state === "epuise") out.push({ kind: "epuise", title: "Épuisé sur Temu", body: `${name} n’est plus en stock sur Temu, dans aucune taille.${suite}` });
      else out.push({ kind: "retire", title: "Retiré de Temu", body: `La page de ${name} n’existe plus sur Temu.${suite}` });
    } else if (!isOut(next.state) && isOut(prev.state)) {
      out.push({
        kind: "retour",
        title: "De retour en stock",
        body: `${name} est de nouveau disponible${size ? ` en ${size}` : ""} sur Temu${next.state === "stock_faible" && next.left != null ? `, mais plus que ${next.left}` : ""}.`,
      });
    } else if (next.state === "stock_faible") {
      out.push({
        kind: "stock_faible",
        title: next.left != null ? `Plus que ${next.left} en stock${size ? ` en ${size}` : ""}` : "Presque épuisé",
        body: `${name} est presque épuisé sur Temu : achetez-le bientôt si vous le voulez.`,
      });
    }
  }
  if (!isOut(next.state) && prev.priceCents && next.priceCents && Math.abs(next.priceCents - prev.priceCents) / prev.priceCents >= PRICE_ALERT_SHARE) {
    const up = next.priceCents > prev.priceCents;
    out.push({
      kind: "prix",
      title: `Prix Temu : ${euros(prev.priceCents)} → ${euros(next.priceCents)}`,
      body: `${name} coûte ${up ? "plus" : "moins"} cher sur Temu${up ? " : vérifiez que le bénéfice tient toujours." : " : c’est peut-être le moment."}`,
    });
  }
  return out;
}

/** Alertes qui partent aussi sur le téléphone (le prix reste dans Vendia). */
export const PUSHED: ReadonlySet<AlertKind> = new Set(["taille_epuisee", "epuise", "retire", "stock_faible", "retour", "a_recommander", "a_retirer", "surveillance"]);

/** Du plus pressé au moins pressé : une annonce à retirer passe avant une bonne nouvelle, même plus récente. */
const PRESSE: AlertKind[] = ["a_retirer", "retire", "epuise", "taille_epuisee", "surveillance", "stock_faible", "a_recommander", "retour", "prix"];
export const plusPressee = <A extends { kind: string }>(alertes: A[]): A | null =>
  alertes.reduce<A | null>((m, a) => (!m || PRESSE.indexOf(a.kind as AlertKind) < PRESSE.indexOf(m.kind as AlertKind) ? a : m), null);

/** La page ouverte quand on touche l'alerte : celle de l'objet quand il y a quelque chose à y faire. */
export function lienAlerte(kind: string, productId: string | null): string {
  if (!productId) return "/recherche/stock";
  return ["taille_epuisee", "epuise", "retire", "a_recommander", "a_retirer"].includes(kind) ? `/recherche/objet/${productId}` : `/recherche/stock#p-${productId}`;
}

function euros(cents: number): string {
  return `${(cents / 100).toFixed(2).replace(".", ",").replace(",00", "")} €`;
}

export const STATE_LABEL: Record<StockState, string> = {
  inconnu: "Pas encore vérifié",
  en_stock: "En stock",
  stock_faible: "Presque épuisé",
  taille_epuisee: "Taille épuisée",
  epuise: "Épuisé",
  retire: "Retiré de Temu",
};

export const PROBLEM_LABEL: Record<Problem, string> = {
  verification: "Temu demande une vérification : ouvrez Temu dans Chrome sur votre PC et faites-la vous-même.",
  connexion: "Temu demande de se connecter : connectez-vous à Temu dans Chrome sur votre PC.",
  illisible: "La page Temu n’a pas pu être lue : la prochaine vérification réessaiera.",
  reseau: "Temu ne répondait pas : la prochaine vérification réessaiera.",
};

/** Où en est la surveillance, d'après les dernières lectures arrivées dans Vendia. Même règle que « private.surveiller() » dans la base. */
export type Veille = "vide" | "attente" | "marche" | "connexion" | "verification" | "illisible" | "arretee";
export interface Lecture {
  stock_checked_at: string | null;
  stock_problem: string | null;
  stock_problem_at: string | null;
}
const HEURE = 3600e3;
/** L'extension lit au plus dix pages Temu par heure : au-delà de dix objets, chacun attend un peu plus son tour. */
const PAR_HEURE = 10;
export const rythme = (heures: number, objets: number): number => Math.max(heures, Math.ceil(objets / PAR_HEURE));

export function veilleDe(objets: Lecture[], heures: number, now: number): { etat: Veille; vu: string | null } {
  if (!objets.length) return { etat: "vide", vu: null };
  const plusRecent = (c: "stock_checked_at" | "stock_problem_at") => objets.reduce<Lecture | null>((m, o) => (o[c] && (!m || o[c]! > m[c]!) ? o : m), null);
  const vu = plusRecent("stock_checked_at")?.stock_checked_at ?? null;
  const rate = plusRecent("stock_problem_at");
  const [tVu, tRate] = [vu ? Date.parse(vu) : 0, rate ? Date.parse(rate.stock_problem_at!) : 0];
  if (!tVu && !tRate) return { etat: "attente", vu };
  if (tRate > tVu && (rate!.stock_problem === "connexion" || rate!.stock_problem === "verification")) return { etat: rate!.stock_problem, vu };
  const limite = now - (heures + 2) * HEURE;
  if (tVu >= limite) return { etat: "marche", vu };
  return { etat: tRate >= limite ? "illisible" : "arretee", vu };
}

/** Les caractéristiques proposées (Taille : S, M, L…) avec, pour chaque valeur, sa disponibilité. */
export function optionsOf(variants: Variant[]): { name: string; values: { value: string; available: boolean; left: number | null }[] }[] {
  const order: string[] = [];
  const byName = new Map<string, Map<string, { value: string; available: boolean; left: number | null }>>();
  for (const v of variants) {
    for (const [name, value] of Object.entries(v.specs)) {
      if (!byName.has(name)) {
        byName.set(name, new Map());
        order.push(name);
      }
      const values = byName.get(name)!;
      const cur = values.get(value) ?? { value, available: false, left: 0 as number | null };
      cur.available ||= v.available;
      cur.left = v.available ? (cur.left != null && v.left != null ? cur.left + v.left : null) : cur.left;
      values.set(value, cur);
    }
  }
  return order.map((name) => ({ name, values: [...byName.get(name)!.values()].map((x) => ({ ...x, left: x.available ? x.left : 0 })) }));
}
