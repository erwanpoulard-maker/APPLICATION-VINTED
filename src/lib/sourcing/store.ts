import "server-only";

import { resolveCategory, sizesFor } from "@/lib/catalog/vinted";
import { retouchPathsOf, signPhotoPaths } from "@/lib/data/queries";
import { missingForPublish } from "@/lib/domain/publish-plan";
import type { ItemStatus } from "@/lib/domain/status";
import { VUES_PREUVE } from "@/lib/photos/gemini-format";
import { hasGeminiBackground, retouchState } from "@/lib/photos/retouch";
import { cleanChoice, choiceLabel, type StockState } from "@/lib/stock/evaluate";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { AEtudier, ATrier, Tri } from "./agents";
import { juger, lireDossier, type Calcul, type Dossier, type Jugement, type Piste } from "./equipe";
import { readFacts, readGemini } from "./listing";
import { brandRisk, DEFAULT_MARGIN_SETTINGS, normalizeQuery, parsePriceToCents, temuGoodsId, type MarginSettings } from "./margin";
import type { EnCours, Exemplaire, Objet, Statut } from "./objets";
import { coutDe, lireReglages, venteDe, type ReglagesDropshipping } from "./reglages";
import { ecrireRayon, ENTREPOT_LOCAL, HORS_SUJET, lireRayon, nombreDeVentes, photoTemu, PISTES, REPERES_LE, repereDe, venteAttendue } from "./vetements";
import { lireVignette } from "./vignettes";
import { readSnapshot, summarize } from "./vinted";

type Tables = Database["public"]["Tables"];
export type SourcingRow = Tables["sourcing_products"]["Row"];
type Insert = Tables["sourcing_products"]["Insert"];

export const NOT_READY = "La base doit d’abord recevoir le fichier ajout-recherche-produits.sql (voir le message de la mise à jour).";
export const STOCK_NOT_READY = "La base doit d’abord recevoir le fichier ajout-dropshipping.sql (voir le message de la mise à jour).";

export async function sourcingContext() {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  return supabase && accountId ? { supabase, accountId } : null;
}
type Contexte = NonNullable<Awaited<ReturnType<typeof sourcingContext>>>;

/** Le contexte, ou l'erreur « base non prête ». */
async function base(): Promise<Contexte> {
  const c = await sourcingContext();
  if (!c) throw new Error(NOT_READY);
  return c;
}

// --- Vos réglages ---

export interface Parametres {
  marge: MarginSettings;
  reglages: ReglagesDropshipping;
  /** Votre prompt Gemini, mot pour mot. */
  prompt: string;
  heures: number;
  /** false tant que la base n'a pas reçu ajout-dropshipping.sql : le stock et les rappels attendent. */
  pret: boolean;
}

export async function lireParametres(c?: Contexte | null): Promise<Parametres> {
  const ctx = c ?? (await sourcingContext());
  const { data } = ctx ? await ctx.supabase.from("account_settings").select("*").eq("account_id", ctx.accountId).maybeSingle() : { data: null };
  return {
    marge: data ? { minProfitCents: data.sourcing_min_profit_cents ?? DEFAULT_MARGIN_SETTINGS.minProfitCents, costPerSaleCents: data.sourcing_cost_per_sale_cents ?? DEFAULT_MARGIN_SETTINGS.costPerSaleCents } : DEFAULT_MARGIN_SETTINGS,
    reglages: lireReglages(data?.dropshipping),
    prompt: data?.background_prompt ?? "",
    heures: data?.stock_check_hours ?? 1,
    pret: !!data && "dropshipping" in data,
  };
}

const calculDe = (p: Parametres): Calcul => ({ offrePct: p.reglages.offrePct, emballageCents: p.marge.costPerSaleCents, beneficeMiniCents: p.marge.minProfitCents });

/** Range des réglages sans effacer le reste (la dernière recherche approfondie est au même endroit). */
export async function rangerReglages(c: Contexte, patch: Partial<ReglagesDropshipping> & { derniere?: Derniere }): Promise<boolean> {
  const { data, error } = await c.supabase.from("account_settings").select("dropshipping").eq("account_id", c.accountId).maybeSingle();
  if (error || !data) return false;
  const avant = data.dropshipping && typeof data.dropshipping === "object" && !Array.isArray(data.dropshipping) ? data.dropshipping : {};
  const { error: e } = await c.supabase.from("account_settings").update({ dropshipping: JSON.parse(JSON.stringify({ ...avant, ...patch })) as Json }).eq("account_id", c.accountId);
  return !e;
}

/** La dernière recherche approfondie : ses pistes servent de repère de prix aux objets trouvés ensuite. */
export interface Derniere {
  mots: string;
  at: string;
  pistes: Piste[];
}
async function derniereRecherche(c: Contexte): Promise<Derniere | null> {
  const { data } = await c.supabase.from("account_settings").select("dropshipping").eq("account_id", c.accountId).maybeSingle();
  const d = (data?.dropshipping as { derniere?: Derniere } | null | undefined)?.derniere;
  return d && Array.isArray(d.pistes) ? d : null;
}

// --- Les objets ---

const COLONNES =
  "id, title, category, search_query, temu_url, image_url, temu_price_cents, bought_price_cents, temu_sales, temu_rating, status, analyzed_at, risk_level, risk_note, resale_cents, vinted_prices_cents, notes, deep_analysis, captures, created_at";
type Ligne = Pick<
  SourcingRow,
  | "id" | "title" | "category" | "search_query" | "temu_url" | "image_url" | "temu_price_cents" | "bought_price_cents" | "temu_sales" | "temu_rating" | "status" | "analyzed_at"
  | "risk_level" | "risk_note" | "resale_cents" | "vinted_prices_cents" | "notes" | "deep_analysis" | "captures"
>;

export const coutLigne = (r: Pick<SourcingRow, "temu_price_cents" | "bought_price_cents" | "notes">, reglages: ReglagesDropshipping) =>
  coutDe({ temuCents: r.temu_price_cents, payeCents: r.bought_price_cents, local: r.notes === ENTREPOT_LOCAL }, reglages);
export const venteLigne = (r: Pick<SourcingRow, "vinted_prices_cents" | "resale_cents">, reglages: ReglagesDropshipping) =>
  venteDe({ prixVinted: r.vinted_prices_cents ?? [], estimationCents: r.resale_cents }, reglages.offrePct);

function objetDe(r: Ligne, p: Parametres): Objet {
  const cout = coutLigne(r, p.reglages);
  const vente = venteLigne(r, p.reglages);
  const dossier = lireDossier(r.deep_analysis);
  const jugement = dossier ? juger({ ...dossier, coutCents: cout?.totalCents ?? dossier.coutCents }, calculDe(p)) : null;
  return {
    id: r.id,
    nom: r.title,
    rayon: r.category,
    recherche: r.search_query,
    photo: photoTemu(r.image_url, 640) ?? r.image_url,
    lien: r.temu_url,
    statut: r.status as Statut,
    image: readGemini(r.captures).length > 0,
    trie: r.analyzed_at != null,
    cout,
    ventes: r.temu_sales,
    nbVentes: nombreDeVentes(r.temu_sales),
    note: r.temu_rating,
    vente,
    resteCents: vente && cout ? vente.cents - cout.totalCents - p.marge.costPerSaleCents : null,
    interdit: r.risk_level === "interdit",
    raison: r.risk_note,
    verdict: jugement ? { cle: jugement.verdict, phrase: jugement.phrase } : null,
  };
}

/** Page « Objets à mettre en vente ». Les anciennes idées sans photo sont seulement comptées. */
export async function listerObjets(): Promise<{ objets: Objet[]; horsSujet: number; anciennes: string[]; parametres: Parametres; pret: boolean }> {
  const c = await sourcingContext();
  const parametres = await lireParametres(c);
  const { data, error } = c ? await c.supabase.from("sourcing_products").select(COLONNES).order("created_at", { ascending: false }).limit(1000) : { data: null, error: true };
  if (error || !data) return { objets: [], horsSujet: 0, anciennes: [], parametres, pret: false };
  const vus = data.filter((r) => r.image_url && r.category !== HORS_SUJET);
  return {
    objets: vus.map((r) => objetDe(r, parametres)),
    horsSujet: data.filter((r) => r.category === HORS_SUJET && r.status === "nouveau").length,
    anciennes: data.filter((r) => !r.image_url && r.status === "nouveau").map((r) => r.id),
    parametres,
    pret: true,
  };
}

type Photo = Pick<Tables["photos"]["Row"], "id" | "item_id" | "thumb_path" | "display_path" | "view" | "retouch">;
type Article = Pick<Tables["items"]["Row"], "id" | "code" | "title" | "status" | "sourcing_id" | "current_price_cents" | "condition" | "size_label" | "created_at"> & { categories: { key: string | null } | null };

const VENDUS = new Set<ItemStatus>(["vendu", "expedie", "termine"]);
const vignetteDe = (p: Photo) => (retouchState(p.retouch) === "done" && p.display_path ? retouchPathsOf(p.display_path).thumb : p.thumb_path);

/** Page « Mise en vente » : les objets pris, chacun avec son exemplaire en cours. `id` : un seul objet. */
export async function objetsEnCours(id?: string): Promise<{ objets: EnCours[]; lignes: SourcingRow[]; parametres: Parametres; dressing: string | null }> {
  const c = await sourcingContext();
  const [parametres, compte] = await Promise.all([lireParametres(c), c?.supabase.from("accounts").select("vinted_member_id").eq("id", c.accountId).maybeSingle()]);
  const dressing = compte?.data?.vinted_member_id ? `https://www.vinted.fr/member/${compte.data.vinted_member_id}` : null;
  if (!c) return { objets: [], lignes: [], parametres, dressing };
  const { supabase } = c;
  const q = supabase.from("sourcing_products").select("*");
  const { data } = await (id ? q.eq("id", id) : q.in("status", ["garde", "achete"])).order("created_at", { ascending: false }).limit(300);
  const lignes = data ?? [];
  if (!lignes.length) return { objets: [], lignes, parametres, dressing };

  // Tous les articles nés de ces objets. Sans ajout-dropshipping.sql, seulement le dernier de chacun.
  const champs = "id, code, title, status, current_price_cents, condition, size_label, created_at, categories(key)";
  const derniers = lignes.flatMap((r) => (r.item_id ? [r.item_id] : []));
  const [lies, seuls] = await Promise.all([
    supabase.from("items").select(`${champs}, sourcing_id`).in("sourcing_id", lignes.map((r) => r.id)).is("deleted_at", null),
    derniers.length ? supabase.from("items").select(champs).in("id", derniers).is("deleted_at", null) : null,
  ]);
  const parObjet = new Map<string, Article[]>(lignes.map((r) => [r.id, []]));
  for (const i of (lies.data ?? []) as Article[]) if (i.sourcing_id) parObjet.get(i.sourcing_id)?.push(i);
  for (const r of lignes) {
    const i = r.item_id ? seuls?.data?.find((x) => x.id === r.item_id) : null;
    if (i && !parObjet.get(r.id)!.some((x) => x.id === i.id)) parObjet.get(r.id)!.push({ ...i, sourcing_id: r.id });
  }
  /** L'exemplaire en cours : celui en ligne d'abord, sinon le plus récent pas encore vendu. */
  const enCours = new Map<string, Article>();
  for (const [objet, articles] of parObjet) {
    const vifs = articles.filter((a) => !VENDUS.has(a.status as ItemStatus) && a.status !== "retire").sort((a, b) => b.created_at.localeCompare(a.created_at));
    const vif = vifs.find((a) => a.status === "publie" || a.status === "reserve") ?? vifs[0];
    if (vif) enCours.set(objet, vif);
  }

  const ids = [...enCours.values()].map((a) => a.id);
  const [photos, annonces] = ids.length
    ? await Promise.all([
        supabase.from("photos").select("id, item_id, thumb_path, display_path, view, retouch").in("item_id", ids).neq("state", "corbeille").order("sort_order"),
        supabase.from("listings").select("item_id, external_url").in("item_id", ids).is("ended_at", null),
      ])
    : [null, null];
  const parArticle = new Map<string, Photo[]>();
  for (const p of photos?.data ?? []) if (p.item_id) parArticle.set(p.item_id, [...(parArticle.get(p.item_id) ?? []), p]);
  const gemini = new Map(lignes.map((r) => [r.id, readGemini(r.captures)]));
  const urls = await signPhotoPaths(supabase, [...(photos?.data ?? []).map(vignetteDe), ...[...gemini.values()].flat().map((g) => g.path)]);

  const objets = lignes.map((r): EnCours => {
    const a = enCours.get(r.id);
    const liste = a ? (parArticle.get(a.id) ?? []) : [];
    const cle = a?.categories?.key ?? null;
    const cat = resolveCategory(cle);
    const exemplaire: Exemplaire | null = a
      ? {
          id: a.id,
          code: a.code,
          titre: a.title,
          statut: a.status as ItemStatus,
          prixCents: a.current_price_cents,
          photos: liste.map((p) => ({ id: p.id, url: urls.get(vignetteDe(p) ?? "") ?? null, fond: VUES_PREUVE.has(p.view ?? "") ? "preuve" : hasGeminiBackground(p.retouch) ? "refait" : "a_refaire" })),
          manque: missingForPublish({
            title: a.title, priceCents: a.current_price_cents, photoCount: liste.length, categoryKey: cle,
            condition: a.condition, sizeLabel: a.size_label, needsSize: cat ? sizesFor(cat.key).length > 1 : false,
          }),
          lienVinted: annonces?.data?.find((l) => l.item_id === a.id)?.external_url ?? null,
        }
      : null;
    return {
      ...objetDe(r, parametres),
      stock: { etat: r.stock_state as StockState, suivi: r.stock_watch, verifieLe: r.stock_checked_at, depuis: r.stock_since, probleme: r.stock_problem, choix: choiceLabel(cleanChoice(r.stock_choice)) },
      enMain: r.units_in_hand ?? 0,
      commandes: r.units_ordered ?? 0,
      vendu: r.reorder_since ?? null,
      laisse: !!r.keep_online_at && !!r.stock_since && r.keep_online_at >= r.stock_since,
      gemini: gemini.get(r.id)!.flatMap((g) => (urls.has(g.path) ? [{ path: g.path, url: urls.get(g.path)! }] : [])),
      exemplaire,
      dejaVendus: parObjet.get(r.id)!.filter((x) => VENDUS.has(x.status as ItemStatus)).length,
    };
  });
  return { objets, lignes, parametres, dressing };
}

/** Le dossier de l'équipe sur un objet, jugé avec vos réglages d'aujourd'hui. */
export function dossierDe(r: SourcingRow, p: Parametres): { dossier: Dossier; jugement: Jugement } | null {
  const dossier = lireDossier(r.deep_analysis);
  if (!dossier) return null;
  return { dossier, jugement: juger({ ...dossier, coutCents: coutLigne(r, p.reglages)?.totalCents ?? dossier.coutCents }, calculDe(p)) };
}

// --- Ranger ce que l'extension a trouvé ---

const court = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) || null : null);

function garde(titre: string, risque: string, raison: string | null) {
  const marque = brandRisk(titre);
  return marque ? { risk_level: "interdit", risk_note: `Cite la marque «\u00a0${marque}\u00a0»\u00a0: sur Temu c’est une copie, interdite sur Vinted.` } : { risk_level: risque, risk_note: raison };
}

/** Objets Temu tels que l'extension les envoie. Rien n'est cru sur parole. */
export interface Brut {
  title?: unknown;
  price?: unknown;
  url?: unknown;
  image?: unknown;
  sales?: unknown;
  rating?: unknown;
  reviews?: unknown;
  specs?: unknown;
  local?: unknown;
  mots?: unknown;
}

function ligneDe(p: Brut, accountId: string): Insert | null {
  const title = court(p?.title, 200);
  if (!title) return null;
  const url = typeof p.url === "string" && /^https:\/\/([a-z0-9-]+\.)*temu\.com\//i.test(p.url) ? p.url.split("?")[0].slice(0, 500) : null;
  const nombre = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const note = nombre(p.rating);
  const avis = nombre(p.reviews);
  return {
    account_id: accountId,
    source: "temu",
    title,
    temu_url: url,
    temu_goods_id: temuGoodsId(url),
    image_url: typeof p.image === "string" && /^https:\/\//.test(p.image) ? p.image.slice(0, 500) : null,
    temu_price_cents: parsePriceToCents(p.price),
    temu_sales: court(p.sales, 60),
    temu_rating: note != null && note > 0 && note <= 5 ? Math.round(note * 10) / 10 : null,
    temu_reviews: avis != null && avis >= 0 ? Math.round(avis) : null,
    temu_specs: court(p.specs, 2000),
    search_query: court(p.mots, 80),
    notes: p.local === true ? ENTREPOT_LOCAL : null,
    ...garde(title, "ok", null),
  };
}

type Connu = Pick<
  SourcingRow,
  "id" | "title" | "source" | "status" | "category" | "analyzed_at" | "temu_goods_id" | "search_query" | "temu_specs" | "temu_price_cents" | "temu_sales" | "temu_rating" | "temu_reviews" | "image_url" | "notes"
>;

/**
 * Range les objets trouvés. Un objet déjà connu n'est pas ajouté deux fois : son prix et ses ventes sont remis à jour,
 * et il repasse au tri s'il avait été écarté comme hors sujet. `aTrier` : ceux que le trieur doit regarder.
 */
export async function rangerTrouves(bruts: Brut[]): Promise<{ ajoutes: number; connus: number; aTrier: string[] }> {
  const { supabase, accountId } = await base();
  const lignes = new Map<string, Insert>();
  for (const b of bruts) {
    const l = ligneDe(b, accountId);
    const cle = l && (l.temu_goods_id ?? normalizeQuery(l.title));
    if (l && cle && !lignes.has(cle)) lignes.set(cle, l);
  }
  if (!lignes.size) return { ajoutes: 0, connus: 0, aTrier: [] };
  const numeros = [...lignes.values()].flatMap((l) => (l.temu_goods_id ? [l.temu_goods_id] : []));
  const connus = new Map<string, Connu>();
  for (let i = 0; i < numeros.length; i += 100) {
    const { data, error } = await supabase
      .from("sourcing_products")
      .select("id, title, source, status, category, analyzed_at, temu_goods_id, search_query, temu_specs, temu_price_cents, temu_sales, temu_rating, temu_reviews, image_url, notes")
      .in("temu_goods_id", numeros.slice(i, i + 100));
    if (error) throw new Error(NOT_READY);
    for (const r of data ?? []) connus.set(r.temu_goods_id!, r);
  }
  const nouveaux = [...lignes.values()].filter((l) => !l.temu_goods_id || !connus.has(l.temu_goods_id));
  const aTrier: string[] = [];
  if (nouveaux.length) {
    const { data, error } = await supabase.from("sourcing_products").insert(nouveaux).select("id");
    if (error) throw new Error(NOT_READY);
    aTrier.push(...(data ?? []).map((r) => r.id));
  }
  const revus = [...connus.values()].map((r) => {
    const l = lignes.get(r.temu_goods_id!)!;
    const retrier = r.status === "nouveau" && (r.analyzed_at == null || r.category === HORS_SUJET);
    if (retrier) aTrier.push(r.id);
    return {
      id: r.id, account_id: accountId, title: r.title, source: r.source,
      // Une page lue à moitié (prix ou photo pas encore affichés) n'efface pas ce qui était déjà connu.
      temu_price_cents: l.temu_price_cents ?? r.temu_price_cents,
      temu_sales: l.temu_sales ?? r.temu_sales,
      temu_rating: l.temu_rating ?? r.temu_rating,
      temu_reviews: l.temu_reviews ?? r.temu_reviews,
      image_url: l.image_url ?? r.image_url,
      notes: l.temu_price_cents != null ? l.notes : r.notes,
      temu_specs: l.temu_specs ?? r.temu_specs,
      search_query: retrier ? l.search_query : (r.search_query ?? l.search_query),
      analyzed_at: retrier ? null : r.analyzed_at,
      category: retrier ? null : r.category,
    };
  });
  if (revus.length) {
    const { error } = await supabase.from("sourcing_products").upsert(revus, { onConflict: "id" });
    if (error) console.error("dropshipping, objets connus:", error.message);
  }
  return { ajoutes: nouveaux.length, connus: revus.length, aTrier };
}

// --- Le tri ---

/** Les objets à montrer au trieur, avec leur photo. */
export async function objetsATrier(ids: string[] | null, max: number): Promise<{ lignes: Ligne[]; objets: ATrier[]; criteres: string }> {
  const c = await base();
  let q = c.supabase.from("sourcing_products").select(COLONNES).eq("status", "nouveau").is("analyzed_at", null).not("image_url", "is", null).order("created_at", { ascending: false }).limit(max);
  if (ids) q = q.in("id", ids.slice(0, max));
  const { data, error } = await q;
  if (error) throw new Error(NOT_READY);
  const lignes = data ?? [];
  const [photos, p] = await Promise.all([Promise.all(lignes.map((r) => lireVignette(r.image_url))), lireParametres(c)]);
  return {
    lignes,
    objets: lignes.map((r, i) => ({ titre: r.title, prixEur: r.temu_price_cents != null ? r.temu_price_cents / 100 : null, ventes: r.temu_sales, mots: r.search_query, photo: photos[i] })),
    criteres: p.reglages.criteres,
  };
}

const RISQUES = { vert: "ok", orange: "attention", rouge: "interdit" } as const;

export async function rangerTri(lignes: Ligne[], tri: Tri[]): Promise<void> {
  const c = await base();
  const [{ reglages }, derniere] = await Promise.all([lireParametres(c), derniereRecherche(c)]);
  const now = new Date().toISOString();
  await Promise.all(
    lignes.map((r, i) => {
      const t = tri.find((x) => x.numero === i);
      // Sans réponse pour cet objet : il reste montré tel quel, sans repasser au tri à chaque fois.
      let patch: Partial<Insert> = { analyzed_at: now };
      if (t) {
        const vetement = t.rayon !== "Autre" ? t.rayon : null;
        const piste = derniere?.pistes.find((p) => r.search_query && normalizeQuery(p.mots) === normalizeQuery(r.search_query));
        const connu = PISTES.some((p) => p.cle === t.type);
        // Un vêtement relevé sur Vinted a son repère ; un autre objet, seulement les prix prouvés par le chasseur.
        const repere =
          vetement && (connu || !piste?.juste_eur)
            ? { r: repereDe(t.type, vetement), prix: t.prix_occasion_eur ?? Number.NaN }
            : piste?.juste_eur != null
              ? { r: { bas: piste.bas_eur ?? piste.juste_eur, milieu: piste.juste_eur, haut: piste.haut_eur ?? piste.juste_eur }, prix: piste.juste_eur }
              : null;
        const vente = repere ? venteAttendue(repere.r, repere.prix, reglages.offrePct) : null;
        const risque = garde(r.title, RISQUES[t.feu], court(t.feu_raison, 300));
        patch = {
          ...patch,
          title: court(t.nom, 120) ?? r.title,
          category: !t.correspond ? HORS_SUJET : vetement ? ecrireRayon(vetement, t.pour) : (court(t.categorie, 40) ?? "Autre objet"),
          resale_low_cents: vente?.basCents ?? null,
          resale_cents: vente?.venteCents ?? null,
          resale_high_cents: vente?.hautCents ?? null,
          ...(r.risk_level === "interdit" ? {} : risque),
        };
      }
      return c.supabase.from("sourcing_products").update(patch).eq("id", r.id).eq("status", "nouveau");
    }),
  );
}

// --- L'étude d'un objet par l'équipe ---

export async function objetAEtudier(id: string): Promise<{ ligne: SourcingRow; objet: AEtudier; coutCents: number | null; criteres: string; dossier: Dossier | null } | null> {
  const c = await base();
  const { data: r, error } = await c.supabase.from("sourcing_products").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(NOT_READY);
  if (!r) return null;
  const { reglages } = await lireParametres(c);
  const cout = coutLigne(r, reglages);
  const snap = readSnapshot(r.vinted_snapshot);
  const vu = snap ? summarize(snap) : null;
  const rayon = lireRayon(r.category);
  const repere = rayon ? repereDe("autre", rayon.rayon) : null;
  const facts = readFacts(r.capture_facts);
  return {
    ligne: r,
    objet: {
      titre: r.title,
      lien: r.temu_url,
      prixEur: r.temu_price_cents != null ? r.temu_price_cents / 100 : null,
      coutEur: cout ? cout.totalCents / 100 : null,
      fiche: [r.temu_specs, facts?.material, facts?.dimensions].filter(Boolean).join(" ; ") || null,
      releve:
        vu?.typicalCents != null
          ? `${vu.count} annonces lues sur une page de recherche Vinted, prix du milieu ${(vu.typicalCents / 100).toFixed(2)} €, ${Math.round(vu.newShare * 100)} % en neuf.`
          : repere
            ? `prix demandés sur Vinted pour ce rayon, en très bon état, lus le ${REPERES_LE} : ${repere.bas} € (bas), ${repere.milieu} € (milieu), ${repere.haut} € (haut).`
            : null,
      photo: await lireVignette(r.image_url, 640),
    },
    coutCents: cout?.totalCents ?? null,
    criteres: reglages.criteres,
    dossier: lireDossier(r.deep_analysis),
  };
}

export async function rangerDossier(id: string, dossier: Dossier): Promise<void> {
  const c = await base();
  const { reglages } = await lireParametres(c);
  const e = dossier.expertise;
  const apres = (eur: number | null) => (eur != null && eur > 0 ? Math.round(eur * (100 - reglages.offrePct)) : null);
  const juste = [e.juste_eur, dossier.contre?.juste_eur].filter((x): x is number => x != null && x > 0);
  const { data: r } = await c.supabase.from("sourcing_products").select("title, risk_level, risk_note").eq("id", id).maybeSingle();
  const { error } = await c.supabase
    .from("sourcing_products")
    .update({
      deep_analysis: JSON.parse(JSON.stringify(dossier)) as Json,
      deep_at: dossier.at,
      resale_low_cents: apres(e.vite_eur),
      resale_cents: apres(juste.length ? Math.min(...juste) : null),
      resale_high_cents: apres(e.haut_eur),
      demand: Math.min(5, Math.max(1, Math.round(e.demande) || 1)),
      ...(r?.risk_level === "interdit" ? {} : garde(r?.title ?? "", RISQUES[e.feu], court(e.feu_raison, 300))),
    })
    .eq("id", id);
  if (error) throw new Error(NOT_READY);
}

// --- Prix lus sur Vinted ---

/** Relevés Vinted envoyés par l'extension : rangés sur les objets dont la recherche (ou le nom) correspond. */
export async function saveSnapshots(raw: unknown[]): Promise<number> {
  const { supabase } = await base();
  const { data, error } = await supabase.from("sourcing_products").select("id, title, search_query");
  if (error) throw new Error(NOT_READY);
  let updated = 0;
  for (const r of raw.slice(0, 50)) {
    const snap = readSnapshot(r);
    if (!snap) continue;
    const q = normalizeQuery(snap.query);
    const ids = (data ?? []).filter((d) => normalizeQuery(d.search_query ?? "") === q || normalizeQuery(d.title) === q).map((d) => d.id);
    if (!ids.length) continue;
    const { error: e } = await supabase
      .from("sourcing_products")
      .update({ vinted_snapshot: JSON.parse(JSON.stringify(snap)) as Json, vinted_prices_cents: summarize(snap).prices, vinted_checked_at: new Date(snap.at).toISOString() })
      .in("id", ids);
    if (!e) updated += ids.length;
  }
  return updated;
}
