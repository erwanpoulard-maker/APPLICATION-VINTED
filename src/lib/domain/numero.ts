/**
 * Le numéro que la personne écrit elle-même sur le vêtement (« 1.15 »).
 * Vendia en propose un, elle décide : rien n'est jamais numéroté tout seul.
 */

export const NUMERO_MAX = 20;
/** Première proposition quand aucun article n'a encore de numéro. */
export const PREMIER_NUMERO = "1.1";
/** La base n'a pas encore la case « numero » (ajout-numero.sql). */
export const NUMERO_ABSENT = "Les numéros ne sont pas encore activés dans la base (ajout-numero.sql).";

/** Le numéro tel qu'on le garde : « n° 1,15 » devient « 1.15 ». Vide = pas de numéro. */
export function normaliserNumero(brut: string | null | undefined): string | null {
  const v = (brut ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:num[ée]ro\s+|n\s?[°º]\s*|no\.?\s+(?=\d)|#\s*)/i, "")
    .replace(/(\d) ?, ?(?=\d)/g, "$1.")
    .slice(0, NUMERO_MAX)
    .replace(/[\s.,;:]+$/, "")
    .trim();
  return v || null;
}

/** Deux écritures du même numéro (« a12 », « A 12 ») ont la même clé. */
export const cleNumero = (numero: string): string => numero.toLowerCase().replace(/\s+/g, "");

/** 1.2 avant 1.10, comme on range des étiquettes. */
export const comparerNumeros = (a: string, b: string): number => a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" });

/** « N° 1.15 », ou « Sans numéro ». */
export const direNumero = (numero: string | null | undefined): string => (numero ? `N° ${numero}` : "Sans numéro");

/** Un article dans une phrase : « N° 1.15 », sinon son titre entre guillemets. */
export const designer = (a: { numero: string | null | undefined; titre: string | null | undefined }): string => (a.numero ? `N° ${a.numero}` : `« ${a.titre?.trim() || "Sans titre"} »`);

/** Le numéro d'à côté : 1.15 → 1.16, A09 → A10. Null quand il n'y a rien à compter. */
export function numeroVoisin(numero: string, pas: 1 | -1 = 1): string | null {
  const m = /^(.*\D|)(\d{1,9})\D*$/.exec(numero);
  if (!m) return null;
  const valeur = Number(m[2]) + pas;
  if (valeur < 1) return null;
  const suite = m[1] + (m[2].startsWith("0") ? String(valeur).padStart(m[2].length, "0") : String(valeur));
  return suite.length <= NUMERO_MAX ? suite : null;
}

function libreDepuis(numero: string, pas: 1 | -1, pris: ReadonlySet<string>): string | null {
  let suivant = numeroVoisin(numero, pas);
  while (suivant && pris.has(cleNumero(suivant))) suivant = numeroVoisin(suivant, pas);
  return suivant;
}

/** Un article dans l'ordre où il a été créé (`n`), avec son numéro s'il en a un. */
export interface Numerotable {
  id: string;
  n: number;
  numero: string | null;
}

/**
 * Le numéro à proposer pour un article : celui qui suit l'article numéroté le plus
 * proche. Si ce voisin est plus récent, on compte à l'envers : en remplissant une
 * séance par la fin, 1.15 est suivi de 1.14. Sans `id`, l'article est tout nouveau.
 */
export function proposerNumero(articles: readonly Numerotable[], id: string | null = null): string | null {
  const tous = [...articles].sort((a, b) => a.n - b.n);
  const ici = id ? tous.findIndex((a) => a.id === id) : tous.length;
  const autres = tous.filter((a) => a.numero && a.id !== id);
  if (!autres.length) return PREMIER_NUMERO;
  const pris = new Set(autres.map((a) => cleNumero(a.numero!)));
  for (let k = 1; k <= tous.length; k++) {
    const avant = tous[ici - k]?.numero;
    if (avant) return libreDepuis(avant, 1, pris);
    const apres = tous[ici + k]?.numero;
    if (apres) return libreDepuis(apres, -1, pris) ?? libreDepuis(apres, 1, pris);
  }
  return null;
}

/** Plusieurs numéros tapés d'un coup : « 1.1 à 1.15, 2.3 » donne 1.1, 1.2… 1.15 et 2.3. */
export function listeNumeros(texte: string): string[] {
  const sortie = new Map<string, string>();
  const ajouter = (n: string) => sortie.has(cleNumero(n)) || sortie.set(cleNumero(n), n);
  for (const bout of texte.split(/[;\n]|,(?!\d)|(?<!\d),/)) {
    const [de, a] = bout.split(/\s+(?:à|a|au|-|–)\s+/i).map(normaliserNumero);
    if (!de) continue;
    if (!a) {
      ajouter(de);
      continue;
    }
    // On compte de l'un à l'autre ; une suite qui n'arrive jamais au bout ne donne que ses deux extrémités.
    const suite = [de];
    while (suite.length < 500 && cleNumero(suite.at(-1)!) !== cleNumero(a)) {
      const suivant = numeroVoisin(suite.at(-1)!);
      if (!suivant) break;
      suite.push(suivant);
    }
    (cleNumero(suite.at(-1)!) === cleNumero(a) ? suite : [de, a]).forEach(ajouter);
  }
  return [...sortie.values()];
}

/**
 * Propositions pour une séance qu'on importe, dans l'ordre des photos : chaque case vide
 * suit la précédente, et ce que la personne tape relance la suite (2.1, puis 2.2, 2.3…).
 */
export function proposerSuite(tapes: readonly (string | null | undefined)[], premier: string | null, dejaPris: Iterable<string> = []): (string | null)[] {
  const pris = new Set([...dejaPris].map(cleNumero));
  for (const t of tapes) if (t) pris.add(cleNumero(t));
  let dernier: string | null = null;
  return tapes.map((tape) => {
    if (tape) {
      dernier = tape;
      return null;
    }
    const idee = dernier ? libreDepuis(dernier, 1, pris) : premier && pris.has(cleNumero(premier)) ? libreDepuis(premier, 1, pris) : premier;
    if (idee) {
      dernier = idee;
      pris.add(cleNumero(idee));
    }
    return idee;
  });
}

/** « A21 à A23, 2.2 » : plusieurs numéros, dits comme on les dirait. */
export function direSuite(numeros: readonly string[]): string {
  const blocs: string[][] = [];
  for (const n of numeros) {
    const bloc = blocs.at(-1);
    const attendu = bloc && numeroVoisin(bloc.at(-1)!);
    if (attendu && cleNumero(attendu) === cleNumero(n)) bloc.push(n);
    else blocs.push([n]);
  }
  return blocs.map((b) => (b.length > 2 ? `${b[0]} à ${b.at(-1)}` : b.join(", "))).join(", ");
}

/** Numéros portés par plusieurs articles à la fois (clés). Les articles vendus rendent leur numéro. */
export function numerosEnDouble(articles: Iterable<{ numero: string | null; vendu?: boolean }>): Set<string> {
  const vus = new Set<string>();
  const doubles = new Set<string>();
  for (const a of articles) {
    if (!a.numero || a.vendu) continue;
    const cle = cleNumero(a.numero);
    if (vus.has(cle)) doubles.add(cle);
    vus.add(cle);
  }
  return doubles;
}
