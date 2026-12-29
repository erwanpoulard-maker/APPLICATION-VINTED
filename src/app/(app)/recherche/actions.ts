"use server";

import { refresh } from "next/cache";
import { reprendre } from "@/lib/domain/copie";
import { parseEurosToCents } from "@/lib/money";
import { isUsedCondition, readCaptures, readGemini, writeImages } from "@/lib/sourcing/listing";
import { classer, type Statut } from "@/lib/sourcing/objets";
import { MAX_CRITERES, prixAffiche } from "@/lib/sourcing/reglages";
import { coutLigne, listerObjets, NOT_READY, objetsEnCours, rangerReglages, saveSnapshots, sourcingContext, STOCK_NOT_READY, venteLigne } from "@/lib/sourcing/store";
import type { Database, Json } from "@/lib/supabase/database.types";

type Reponse = { error?: string };
const SANS_BASE = "Base de données non branchée.";
const STATUTS = new Set<Statut>(["nouveau", "garde", "ecarte", "achete"]);
const MAX_PIECES = 999;

/** « Je le prends », « Non », ou retour en arrière. Un objet pris est surveillé sur Temu ; un objet écarté ne l'est plus. */
export async function setSourcingStatus(id: string, statut: Statut): Promise<Reponse> {
  const c = await sourcingContext();
  if (!c) return { error: SANS_BASE };
  if (!STATUTS.has(statut)) return { error: "Statut inconnu." };
  const { error } = await c.supabase.from("sourcing_products").update({ status: statut }).eq("id", id);
  if (error) return { error: NOT_READY };
  // À part : sans le fichier ajout-suivi-stock.sql, la colonne manque mais le choix est bien enregistré.
  await c.supabase.from("sourcing_products").update({ stock_watch: statut === "garde" || statut === "achete" }).eq("id", id);
  refresh();
  return {};
}

export async function deleteSourcing(ids: string[]): Promise<Reponse> {
  const c = await sourcingContext();
  if (!c) return { error: SANS_BASE };
  const { data, error } = await c.supabase.from("sourcing_products").delete().in("id", ids.slice(0, 1000)).select("captures");
  if (error) return { error: NOT_READY };
  const images = (data ?? []).flatMap((r) => [...readCaptures(r.captures), ...readGemini(r.captures)].map((x) => x.path));
  if (images.length) await c.supabase.storage.from("photos").remove(images);
  refresh();
  return {};
}

/** Les meilleurs objets que ces recherches viennent de ramener : l'équipe les étudie ensuite un par un. */
export async function meilleursDe(recherches: string[], combien: number): Promise<{ id: string; nom: string }[]> {
  const mots = new Set(recherches.map((m) => m.trim().toLowerCase()));
  const { objets } = await listerObjets();
  return classer(objets.filter((o) => o.statut === "nouveau" && o.trie && !o.interdit && !o.verdict && o.cout && mots.has((o.recherche ?? "").trim().toLowerCase())))
    .slice(0, Math.min(5, combien))
    .map((o) => ({ id: o.id, nom: o.nom }));
}

// --- Votre stock ---

type Stock = { units_in_hand: number; units_ordered: number };
const LUS = { a_recommander: ["a_recommander"], retrait: ["taille_epuisee", "epuise", "retire", "a_retirer"] };

async function stockDe(id: string) {
  const c = await sourcingContext();
  if (!c) return { error: SANS_BASE } as const;
  const { data, error } = await c.supabase.from("sourcing_products").select("units_in_hand, units_ordered").eq("id", id).maybeSingle();
  if (error) return { error: STOCK_NOT_READY } as const;
  return data ? ({ c, stock: data as Stock } as const) : ({ error: "Objet introuvable." } as const);
}
type Pret = Extract<Awaited<ReturnType<typeof stockDe>>, { c: unknown }>;

type Patch = Database["public"]["Tables"]["sourcing_products"]["Update"];

async function ranger({ c }: Pret, id: string, patch: Patch, vues?: string[]): Promise<Reponse> {
  const { error } = await c.supabase.from("sourcing_products").update(patch).eq("id", id);
  if (error) return { error: STOCK_NOT_READY };
  if (vues) await c.supabase.from("stock_alerts").update({ seen_at: new Date().toISOString() }).eq("product_id", id).in("kind", vues).is("seen_at", null);
  refresh();
  return {};
}

/** « C'est commandé » : combien, et le total payé (port et douane compris). Le prix d'un exemplaire s'en déduit. */
export async function noterCommande(id: string, quantite: number, total: string): Promise<Reponse> {
  const s = await stockDe(id);
  if ("error" in s) return { error: s.error };
  const n = Math.round(Number(quantite));
  if (!(n >= 1 && n <= MAX_PIECES)) return { error: "Indiquez combien vous en avez commandé." };
  const cents = total.trim() ? parseEurosToCents(total) : null;
  if (total.trim() && cents == null) return { error: `Montant illisible : « ${total} »` };
  return ranger(s, id, { units_ordered: Math.min(MAX_PIECES, s.stock.units_ordered + n), reorder_since: null, stock_watch: true, ...(cents != null ? { bought_price_cents: Math.round(cents / n) } : {}) }, LUS.a_recommander);
}

/** « Reçu » : tout ce qui était en route est maintenant chez vous. */
export async function recevoir(id: string): Promise<Reponse> {
  const s = await stockDe(id);
  if ("error" in s) return { error: s.error };
  return ranger(s, id, { units_in_hand: Math.min(MAX_PIECES, s.stock.units_in_hand + s.stock.units_ordered), units_ordered: 0 });
}

/** Le compteur « chez vous », corrigé à la main. */
export async function ajusterStock(id: string, enMain: number): Promise<Reponse> {
  const s = await stockDe(id);
  if ("error" in s) return { error: s.error };
  const n = Math.round(Number(enMain));
  return n >= 0 && n <= MAX_PIECES ? ranger(s, id, { units_in_hand: n }) : { error: "Nombre impossible." };
}

/** « Je n'en reprends pas » : plus de rappel, et plus de surveillance s'il n'en reste aucun à vendre. */
export async function nePasReprendre(id: string): Promise<Reponse> {
  const s = await stockDe(id);
  if ("error" in s) return { error: s.error };
  const { objets } = await objetsEnCours(id);
  const encore = s.stock.units_in_hand > 0 || s.stock.units_ordered > 0 || !!objets[0]?.exemplaire;
  return ranger(s, id, { reorder_since: null, ...(encore ? {} : { stock_watch: false }) }, LUS.a_recommander);
}

/** Le prix payé pour un exemplaire, tout compris. Repris sur l'article en cours, qui calcule le bénéfice à la vente. */
export async function saveBoughtPrice(id: string, brut: string): Promise<Reponse> {
  const c = await sourcingContext();
  if (!c) return { error: SANS_BASE };
  const cents = brut.trim() ? parseEurosToCents(brut) : null;
  if (brut.trim() && cents == null) return { error: `Montant illisible : « ${brut} »` };
  const { error } = await c.supabase.from("sourcing_products").update({ bought_price_cents: cents }).eq("id", id);
  if (error) return { error: NOT_READY };
  const { objets } = await objetsEnCours(id);
  const e = objets[0]?.exemplaire;
  if (e && objets[0].cout) await c.supabase.from("items").update({ purchase_price_cents: objets[0].cout.totalCents }).eq("id", e.id);
  refresh();
  return {};
}

// --- Temu ne l'a plus ---

const GARDE = "Gardé pour moi : plus de fournisseur sur Temu.";

/** Vous avez retiré l'annonce sur Vinted : l'article sort de la vente, vous le gardez. Vendia n'a rien fait sur Vinted. */
export async function retirerDeVinted(id: string): Promise<Reponse> {
  const s = await stockDe(id);
  if ("error" in s) return { error: s.error };
  const { data: enLigne, error } = await s.c.supabase.from("items").select("id, notes").eq("sourcing_id", id).in("status", ["publie", "reserve"]).is("deleted_at", null);
  if (error) return { error: STOCK_NOT_READY };
  if (!enLigne?.length) return { error: "Aucune annonce en ligne pour cet objet." };
  for (const i of enLigne) {
    const r = await s.c.supabase.from("items").update({ status: "retire", notes: [i.notes, GARDE].filter(Boolean).join(" ") }).eq("id", i.id);
    if (r.error) return { error: "Non enregistré, réessayez." };
  }
  await s.c.supabase.from("listings").update({ ended_at: new Date().toISOString(), end_reason: "retire" }).in("item_id", enLigne.map((i) => i.id)).is("ended_at", null);
  const reste = Math.max(0, s.stock.units_in_hand - enLigne.length);
  // Plus rien à vendre ni en route : l'objet quitte la « Mise en vente » et n'est plus surveillé.
  const fini = !reste && !s.stock.units_ordered;
  return ranger(s, id, { units_in_hand: reste, ...(fini ? { status: "ecarte", stock_watch: false, reorder_since: null } : {}) }, LUS.retrait);
}

/** Vous laissez l'annonce malgré tout : plus de rappel pour cette rupture. */
export async function laisserEnVente(id: string): Promise<Reponse> {
  const s = await stockDe(id);
  return "error" in s ? { error: s.error } : ranger(s, id, { keep_online_at: new Date().toISOString() }, LUS.retrait);
}

// --- L'annonce ---

const LISTING_NOT_READY = "La base doit d’abord recevoir le fichier ajout-produit-vers-annonce.sql.";

/**
 * Commence l'annonce de l'exemplaire que vous avez en main, ou rend celle déjà commencée.
 * Le suivant d'un objet déjà vendu reprend le texte et les mesures du précédent, jamais ses photos.
 */
export async function startListing(id: string, condition: string, used: boolean): Promise<{ error?: string; itemId?: string; code?: string }> {
  const c = await sourcingContext();
  if (!c) return { error: SANS_BASE };
  if (used !== true || !isUsedCondition(condition)) return { error: "Vinted interdit de revendre du neuf acheté pour ça : cochez la case quand l’article a servi." };
  const { objets, lignes, parametres } = await objetsEnCours(id);
  const [o, p] = [objets[0], lignes[0]];
  if (!o || !p) return { error: "Objet introuvable." };
  if (!("item_id" in p)) return { error: LISTING_NOT_READY };
  if (o.interdit) return { error: o.raison ?? "Cet objet est interdit sur Vinted." };
  if (o.exemplaire) {
    await c.supabase.from("items").update({ condition }).eq("id", o.exemplaire.id);
    return { itemId: o.exemplaire.id, code: o.exemplaire.code };
  }

  const cout = coutLigne(p, parametres.reglages)?.totalCents ?? null;
  const vente = venteLigne(p, parametres.reglages)?.cents ?? null;
  const { data: avant } = parametres.pret
    ? await c.supabase.from("items").select("*").eq("sourcing_id", id).is("deleted_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle()
    : p.item_id
      ? await c.supabase.from("items").select("*").eq("id", p.item_id).is("deleted_at", null).maybeSingle()
      : { data: null };
  const { data: item, error } = await c.supabase
    .from("items")
    .insert({
      title: p.title,
      target_price_cents: vente,
      ...(avant ? reprendre(avant) : {}),
      account_id: c.accountId,
      status: "brouillon",
      condition,
      purchase_price_cents: cout,
      purchase_source: "Temu",
      ...(parametres.pret ? { sourcing_id: id } : {}),
    })
    .select("id, code")
    .single();
  if (error || !item) return { error: "L’article n’a pas pu être créé. Réessayez." };
  const { error: lien } = await c.supabase
    .from("sourcing_products")
    .update({ item_id: item.id, ...(p.status === "nouveau" || p.status === "ecarte" ? { status: "garde" } : {}), ...(parametres.pret && !p.units_in_hand ? { units_in_hand: 1 } : {}) })
    .eq("id", id);
  if (lien) {
    await c.supabase.from("items").update({ deleted_at: new Date().toISOString() }).eq("id", item.id);
    return { error: LISTING_NOT_READY };
  }
  const prix = avant?.current_price_cents ?? prixAffiche(vente, parametres.reglages.offrePct);
  const histoire = [
    ...(cout != null ? [{ item_id: item.id, price_cents: cout, kind: "achat" }] : []),
    ...(prix != null ? [{ item_id: item.id, price_cents: prix, kind: "estimation" }] : []),
  ];
  if (histoire.length) await c.supabase.from("price_history").insert(histoire);
  if (avant) {
    const { data: mesures } = await c.supabase.from("item_measurements").select("measure_definition_id, value_cm").eq("item_id", avant.id);
    if (mesures?.length) await c.supabase.from("item_measurements").insert(mesures.map((m) => ({ ...m, item_id: item.id })));
  }
  return { itemId: item.id, code: item.code };
}

/** Retire une image de Gemini gardée avec l'objet. */
export async function retirerImage(id: string, path: string): Promise<Reponse> {
  const c = await sourcingContext();
  if (!c) return { error: SANS_BASE };
  const { data } = await c.supabase.from("sourcing_products").select("captures").eq("id", id).maybeSingle();
  const images = readGemini(data?.captures);
  if (!images.some((x) => x.path === path)) return {};
  const { error } = await c.supabase
    .from("sourcing_products")
    .update({ captures: writeImages(readCaptures(data?.captures), images.filter((x) => x.path !== path)) as unknown as Json })
    .eq("id", id);
  if (error) return { error: "Image non retirée, réessayez." };
  await c.supabase.storage.from("photos").remove([path]);
  refresh();
  return {};
}

// --- Prix lus sur Vinted, réglages ---

/** Relevés Vinted faits par l'extension. Renvoie le nombre d'objets mis à jour. */
export async function saveVintedSnapshots(snapshots: unknown[]): Promise<{ error?: string; updated: number }> {
  try {
    const updated = await saveSnapshots(Array.isArray(snapshots) ? snapshots : []);
    if (updated) refresh();
    return { updated };
  } catch {
    return { error: NOT_READY, updated: 0 };
  }
}

export type EtatParametres = { error?: string; saved?: boolean };

export async function saveParametres(_avant: EtatParametres, f: FormData): Promise<EtatParametres> {
  const c = await sourcingContext();
  if (!c) return { error: SANS_BASE };
  const texte = (nom: string) => String(f.get(nom) ?? "").trim();
  const [port, douane, mini, frais] = ["port", "douane", "mini", "frais"].map((k) => parseEurosToCents(texte(k) || "0"));
  const offre = Number(texte("offre").replace(",", "."));
  const heures = Math.round(Number(texte("heures")));
  if (port == null || douane == null || mini == null || frais == null) return { error: "Un montant est illisible. Exemple : 6 ou 0,30." };
  if (!(offre >= 0 && offre <= 50)) return { error: "La place pour les offres va de 0 à 50 %." };
  if (![1, 2, 3, 6, 12, 24].includes(heures)) return { error: "Choisissez la fréquence dans la liste." };
  const { error } = await c.supabase
    .from("account_settings")
    .update({ sourcing_min_profit_cents: mini, sourcing_cost_per_sale_cents: frais, stock_check_hours: heures })
    .eq("account_id", c.accountId);
  if (error) return { error: NOT_READY };
  const fait = await rangerReglages(c, {
    criteres: texte("criteres").slice(0, MAX_CRITERES), offrePct: Math.round(offre), portCents: port, importCents: douane,
    alerteArret: f.get("alerteArret") === "on", eveil: f.get("eveil") === "on",
  });
  refresh();
  return fait ? { saved: true } : { error: `Le bénéfice, les frais et la fréquence sont enregistrés. Pour le reste : ${STOCK_NOT_READY}` };
}

