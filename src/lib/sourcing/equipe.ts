import { z } from "zod";

/**
 * L'équipe de la « Recherche approfondie », reprise de votre roadmap d'agents : chasseur, sourceur,
 * analyste prix, contrôleur, estimateur, contre-expert. Les agents cherchent et écrivent ; tout ce qui
 * décide est ici, en calcul, sans IA : les preuves, les trois cas de marge, les quatre portes et le verdict.
 */

const Feu = z.enum(["vert", "orange", "rouge"]);
export type Feu = z.infer<typeof Feu>;
const euros = z.number().nullable();
const Preuve = z.object({
  fait: z.string().describe("Le fait relevé, avec son chiffre, en une phrase courte"),
  lien: z.string().describe("Adresse https complète de la page où il a été lu"),
  francaise: z.boolean().describe("true si la page parle du marché français"),
});
export type Preuve = z.infer<typeof Preuve>;

/** Ce que le chasseur rapporte : des objets précis à chercher sur Temu. */
export const ChasseSchema = z.object({
  pistes: z.array(
    z.object({
      nom: z.string().describe("Nom court de l'objet, en français, sans marque"),
      mots: z.string().describe("2 à 5 mots à taper sur Temu pour le trouver"),
      pourquoi: z.string().describe("Pourquoi il se revend, en une phrase simple"),
      preuves: z.array(Preuve),
      bas_eur: euros.describe("Prix d'occasion bas, celui qui part vite"),
      juste_eur: euros.describe("Prix d'occasion courant"),
      haut_eur: euros.describe("Prix d'occasion haut, celui qui part lentement"),
      feu: Feu.describe("rouge : à ne pas vendre ; orange : à vérifier ; vert : rien à signaler"),
      feu_raison: z.string().nullable(),
    }),
  ),
});
export type Piste = z.infer<typeof ChasseSchema>["pistes"][number];

/** Le dossier du sourceur, de l'analyste prix et du contrôleur, sur un objet Temu précis. */
export const ExpertiseSchema = z.object({
  resume: z.string().describe("Ce qu'il faut retenir, en deux phrases simples"),
  variante: z.string().nullable().describe("Variante étudiée : taille, couleur, lot"),
  depart: z.string().nullable().describe("D'où part le colis"),
  poids_g: z.number().nullable(),
  secours: z.array(z.object({ nom: z.string(), prix_eur: euros, lien: z.string() })).describe("Autres fournisseurs du même objet"),
  prix: z.array(z.object({ site: z.string(), prix_eur: z.number(), occasion: z.boolean(), lien: z.string() })).describe("Chaque prix de vente relevé en France"),
  plancher: z.object({ enseigne: z.string(), prix_eur: z.number(), lien: z.string() }).nullable().describe("Le même objet neuf, le moins cher trouvé en magasin (Action, Lidl…)"),
  vite_eur: euros.describe("Prix d'occasion « vite vendu »"),
  juste_eur: euros.describe("Prix d'occasion « juste »"),
  haut_eur: euros.describe("Prix d'occasion « haut mais lent »"),
  preuves: z.array(Preuve).describe("Preuves que des gens le cherchent ou l'achètent"),
  demande: z.number().describe("Demande, de 0 à 5"),
  concurrence: z.number().describe("Concurrence, de 0 (saturé) à 5 (presque personne)"),
  concurrence_constat: z.string(),
  demo: z.number().describe("Se comprend et donne envie en une photo, de 0 à 5"),
  logistique: z.number().describe("Envoi, de 0 à 5 : 5 = moins de 500 g, solide, stock en Europe"),
  conformite: z.number().describe("Règles, de 0 à 5 : 0 = interdit"),
  feu: Feu,
  feu_raison: z.string().nullable(),
});
export type Expertise = z.infer<typeof ExpertiseSchema>;

/** Le contre-expert refait les chiffres de son côté et cherche ce qui cloche. */
export const ContreSchema = z.object({
  juste_eur: euros.describe("Prix d'occasion juste, retrouvé sans reprendre celui du dossier"),
  haut_eur: euros,
  leader: z.string().describe("Test du leader : pourquoi l'acheter ici plutôt que chez le plus connu, en une phrase"),
  objections: z.array(z.object({ texte: z.string(), gravite: z.enum(["bloquante", "serieuse", "mineure"]) })),
});
export type Contre = z.infer<typeof ContreSchema>;

const DossierSchema = z.object({
  v: z.literal(2),
  at: z.string(),
  /** Prix de revient au moment de l'étude, en centimes. */
  coutCents: z.number().nullable(),
  expertise: ExpertiseSchema,
  contre: ContreSchema.nullable(),
  /** Les liens ont été retrouvés parmi les pages vraiment lues. */
  controle: z.boolean(),
  /** Ce que l'étude a coûté en IA, en centimes. */
  iaCents: z.number(),
});
export type Dossier = z.infer<typeof DossierSchema>;

/** null pour les analyses d'avant (autre forme). */
export function lireDossier(raw: unknown): Dossier | null {
  const r = DossierSchema.safeParse(raw);
  return r.success ? r.data : null;
}

// --- Les preuves ---

/** Une adresse, sans ce qui change d'une visite à l'autre. */
const adresse = (lien: string) => {
  try {
    const u = new URL(lien);
    return u.protocol === "https:" || u.protocol === "http:" ? `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase() : null;
  } catch {
    return null;
  }
};

/** Garde ce dont le lien a vraiment été lu pendant la recherche. Sans liste de pages lues, tout lien correct est gardé. */
export function gardeVus<T extends { lien: string }>(liste: T[], vus: readonly string[]): T[] {
  const lus = new Set(vus.map(adresse));
  const deja = new Set<string>();
  return liste.filter((x) => {
    const a = adresse(x.lien);
    if (!a || (vus.length > 0 && !lus.has(a))) return false;
    const cle = `${a} ${JSON.stringify(x)}`;
    if (deja.has(cle)) return false;
    deja.add(cle);
    return true;
  });
}

/** Deux preuves de demande au moins, sur deux pages différentes, dont une française. */
export const prouve = (preuves: Preuve[]) => new Set(preuves.map((p) => adresse(p.lien))).size >= 2 && preuves.some((p) => p.francaise);

// --- L'estimateur : trois cas, calculés ---

export interface Calcul {
  offrePct: number;
  /** Emballage, par vente. */
  emballageCents: number;
  beneficeMiniCents: number;
}

const cents = (e: number) => Math.round(e * 100);
const apresOffre = (prixCents: number, c: Calcul) => Math.round(prixCents * (1 - c.offrePct / 100));

/** Le prix Temu à ne pas dépasser pour garder votre bénéfice minimum, douane et port compris. null si aucun prix ne passe. */
export function achatMaxi(justeEur: number | null, fraisCents: number, c: Calcul): number | null {
  if (justeEur == null) return null;
  const max = apresOffre(cents(justeEur), c) - c.emballageCents - c.beneficeMiniCents - fraisCents;
  return max > 0 ? max : null;
}

export interface Cas {
  nom: "prudent" | "normal" | "favorable";
  venteCents: number;
  resteCents: number;
}

export interface Porte {
  nom: string;
  /** null : il manque une information pour le dire. */
  ok: boolean | null;
  pourquoi: string;
}

export type Verdict = "oui" | "essai" | "info" | "non";
export const VERDICTS: Record<Verdict, string> = { oui: "Oui", essai: "À essayer avec un seul", info: "Il manque une info", non: "Non" };

export interface Jugement {
  verdict: Verdict;
  phrase: string;
  cas: Cas[];
  portes: Porte[];
  notes: { nom: string; note: number }[];
  /** Somme des six notes, sur 30. */
  total: number;
  objections: Contre["objections"];
}

const note = (n: number) => (Number.isFinite(n) ? Math.min(5, Math.max(0, Math.round(n))) : 0);
const eur = (c: number) => `${(c / 100).toFixed(2).replace(".", ",").replace(",00", "")} €`;

/** Marge à vue : 5 quand le marché paie quatre fois le prix de revient, 0 quand il paie moins. */
function noteMarge(justeCents: number, coutCents: number): number {
  const fois = justeCents / coutCents;
  return fois >= 4 ? 5 : fois >= 3 ? 4 : fois >= 2 ? 3 : fois >= 1.5 ? 2 : fois > 1 ? 1 : 0;
}

/** Au moins trois prix de vente lus en France pour dire ce que ça vaut ; huit sur trois sites pour en être sûr. */
export const PRIX_MINI = 3;
export const PRIX_SURS = 8;

export function juger(d: Pick<Dossier, "coutCents" | "expertise" | "contre">, c: Calcul): Jugement {
  const { expertise: e, contre } = d;
  // Deux avis sur le prix : le plus bas des deux compte.
  const bas = (a: number | null, b: number | null | undefined) => (a == null ? (b ?? null) : b == null ? a : Math.min(a, b));
  const juste = bas(e.juste_eur, contre?.juste_eur);
  const haut = bas(e.haut_eur, contre?.haut_eur);
  const vite = juste == null ? e.vite_eur : Math.min(e.vite_eur ?? juste, juste);
  const cas: Cas[] =
    d.coutCents == null
      ? []
      : ([["prudent", vite], ["normal", juste], ["favorable", haut]] as const).flatMap(([nom, prix]) => {
          if (prix == null || !(prix > 0)) return [];
          const venteCents = apresOffre(cents(prix), c);
          return [{ nom, venteCents, resteCents: venteCents - d.coutCents! - c.emballageCents }];
        });
  const normal = cas.find((x) => x.nom === "normal") ?? null;

  const discount = e.plancher && juste != null && e.plancher.prix_eur <= juste ? e.plancher : null;
  const preuves = prouve(e.preuves);
  const relevesOk = d.coutCents != null && juste != null && e.prix.length >= PRIX_MINI;
  const sites = new Set(e.prix.map((p) => p.site.trim().toLowerCase())).size;
  const miniCents = d.coutCents == null ? null : Math.round((d.coutCents + c.emballageCents + c.beneficeMiniCents) / (1 - c.offrePct / 100));
  const bloquantes = (contre?.objections ?? []).filter((o) => o.gravite === "bloquante");
  const serieuses = (contre?.objections ?? []).filter((o) => o.gravite === "serieuse");

  const portes: Porte[] = [
    {
      nom: "Des gens le cherchent",
      ok: preuves && !discount,
      pourquoi: discount
        ? `${discount.enseigne} le vend neuf ${eur(cents(discount.prix_eur))}, moins cher que d’occasion.`
        : preuves
          ? `${e.preuves.length} preuves de demande, avec leur page.`
          : "Pas assez de preuves de demande.",
    },
    {
      nom: "Les prix sont relevés",
      ok: relevesOk ? true : null,
      pourquoi:
        d.coutCents == null
          ? "Le prix Temu n’est pas connu."
          : !relevesOk
            ? `Seulement ${e.prix.length} prix de vente trouvé${e.prix.length > 1 ? "s" : ""}.`
            : `${e.prix.length} prix lus sur ${sites} site${sites > 1 ? "s" : ""}${e.prix.length >= PRIX_SURS && sites >= 3 ? "." : " : c’est peu, à confirmer."}`,
    },
    {
      nom: "Le bénéfice tient",
      ok: miniCents == null || haut == null ? null : miniCents <= cents(haut),
      pourquoi: miniCents == null || haut == null ? "Calcul impossible sans les prix." : `Il faut l’afficher ${eur(miniCents)} au moins, le marché monte à ${eur(cents(haut))}.`,
    },
    {
      nom: "Rien de bloquant",
      ok: e.feu !== "rouge" && !bloquantes.length,
      pourquoi: e.feu === "rouge" ? (e.feu_raison ?? "À ne pas vendre.") : (bloquantes[0]?.texte ?? (contre ? "Le contre-expert n’a rien trouvé de bloquant." : "Le contre-expert n’est pas encore passé.")),
    },
  ];

  const notes = [
    { nom: "Demande", note: note(e.demande) },
    { nom: "Marge à vue", note: juste != null && d.coutCents ? noteMarge(cents(juste), d.coutCents) : 0 },
    { nom: "Concurrence", note: note(e.concurrence) },
    { nom: "Se vend en une photo", note: note(e.demo) },
    { nom: "Envoi", note: note(e.logistique) },
    { nom: "Règles", note: e.feu === "rouge" ? 0 : note(e.conformite) },
  ];
  const total = notes.reduce((s, n) => s + n.note, 0);

  const refus = portes.find((p) => p.ok === false);
  const manque = portes.find((p) => p.ok === null);
  const zero = notes.find((n) => n.note === 0);
  const out = (verdict: Verdict, phrase: string): Jugement => ({ verdict, phrase, cas, portes, notes, total, objections: [...bloquantes, ...serieuses, ...(contre?.objections ?? []).filter((o) => o.gravite === "mineure")] });
  if (e.feu === "rouge" || bloquantes.length) return out("non", portes[3].pourquoi);
  if (manque) return out("info", manque.pourquoi);
  if (normal && normal.resteCents <= 0) return out("non", `Vous perdriez ${eur(-normal.resteCents)} par vente au prix courant.`);
  if (refus) return out("non", refus.pourquoi);
  if (zero) return out("non", `${zero.nom} : 0 sur 5.`);
  const reste = normal!.resteCents;
  if (reste >= c.beneficeMiniCents && !serieuses.length && e.feu === "vert" && contre) return out("oui", `Il vous reste environ ${eur(reste)} par vente au prix courant.`);
  return out(
    "essai",
    serieuses[0]?.texte ??
      (e.feu === "orange" && e.feu_raison ? e.feu_raison : `Il vous reste environ ${eur(reste)} par vente au prix courant${reste < c.beneficeMiniCents ? ", sous votre minimum" : ""}.`),
  );
}

// --- Ce que ça coûte ---

/** Dollars par million de jetons (entrée, sortie), et un centime par recherche web. Un dollar est compté comme un euro. */
const TARIFS: Record<string, [number, number]> = { opus: [4, 20], sonnet: [2, 10], haiku: [0.1, 0.5] };

export function coutIaCents(model: string, usage: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null; server_tool_use?: { web_search_requests?: number | null } | null }): number {
  const [entree, sortie] = Object.entries(TARIFS).find(([k]) => model.includes(k))?.[1] ?? TARIFS.opus;
  const lus = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) * 1.25 + (usage.cache_read_input_tokens ?? 0) * 0.1;
  return ((lus * entree + (usage.output_tokens ?? 0) * sortie) / 1e6) * 100 + (usage.server_tool_use?.web_search_requests ?? 0);
}
