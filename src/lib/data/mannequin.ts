import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { compareMannequin, trouverEntieres } from "@/lib/photos/gemini";
import { aRegarder, avantArriere, lireApercus, lireDemande, photosUtiles, PROMPT_MANNEQUIN, sansMannequin, texteMannequin, type Apercu, type Demande, type FicheMannequin } from "@/lib/photos/mannequin";
import { MEASURE_LABELS, resolveCategory } from "@/lib/catalog/vinted";
import { isMannequin } from "@/lib/photos/retouch";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { signPhotoPaths } from "./queries";
import { CREATION_STATUSES } from "./readiness";

/** Photos mannequin : les articles, leurs vraies photos, et l'aperçu rendu par le Gemini de la personne. */

export const MANNEQUIN_NOT_READY = "La base doit d’abord recevoir le fichier ajout-photo-mannequin.sql.";
type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;
export interface Contexte {
  supabase: Client;
  accountId: string;
}

export async function contexteMannequin(): Promise<Contexte | null> {
  const supabase = await createClient();
  const accountId = await getCurrentAccountId();
  return supabase && accountId ? { supabase, accountId } : null;
}

export interface ArticleMannequin extends FicheMannequin {
  id: string;
  code: string;
  numero: string | null;
  titre: string;
  /** Pourquoi pas de mannequin ici ; null quand c'est possible. */
  refus: string | null;
  photos: { id: string; url: string | null }[];
  avant: string | null;
  arriere: string | null;
  /** Plusieurs photos possibles : Vendia doit les regarder pour trouver la face et le dos entiers. */
  aRegarder: boolean;
  /** `differences` : voir Apercu. */
  apercus: { id: string; url: string | null; differences: string[] | null }[];
  /** Pour saisir ses mesures ici même. */
  champs: { key: string; label: string }[];
  valeurs: Record<string, number>;
  /** Demandées depuis le téléphone : en attente du PC, en cours, ou sans résultat. */
  demande: { at: string; etat: "attente" | "cours" | "rate" } | null;
  /** Une image mannequin est déjà parmi les photos de l'article. */
  dansAnnonce: boolean;
}

const SELECT = "id, code, numero, title, size_label, color, mannequin, brands(name), categories(key), item_measurements(value_cm, measure_definitions(key, label, sort_order))";

/** Les articles demandés (par code), sinon ceux qui ne sont pas encore en ligne. */
export async function listerMannequin(codes: string[]): Promise<{ articles: ArticleMannequin[]; prompt: string; pret: boolean } | null> {
  const c = await contexteMannequin();
  if (!c) return null;
  const base = c.supabase.from("items").select(SELECT).is("deleted_at", null).order("item_number", { ascending: false }).limit(100);
  const [{ data: items, error }, { data: reglages }] = await Promise.all([
    codes.length ? base.in("code", codes.slice(0, 100)) : base.in("status", CREATION_STATUSES),
    c.supabase.from("account_settings").select("mannequin_prompt").eq("account_id", c.accountId).maybeSingle(),
  ]);
  if (error) return { articles: [], prompt: PROMPT_MANNEQUIN, pret: false };

  const ids = (items ?? []).map((i) => i.id);
  const { data: photos } = ids.length
    ? await c.supabase.from("photos").select("id, item_id, view, retouch, thumb_path, display_path").in("item_id", ids).neq("state", "corbeille").order("sort_order").limit(1000)
    : { data: [] };
  const apercus = new Map((items ?? []).map((i) => [i.id, lireApercus(i.mannequin)]));
  const signed = await signPhotoPaths(c.supabase, [...(photos ?? []).map((p) => p.thumb_path), ...[...apercus.values()].flat().map((a) => a.path)]);

  const articles = (items ?? []).map((i): ArticleMannequin => {
    const siennes = (photos ?? []).filter((p) => p.item_id === i.id);
    const vraies = photosUtiles(siennes.filter((p) => !isMannequin(p.retouch) && p.display_path));
    const categoryKey = i.categories?.key ?? null;
    return {
      id: i.id,
      code: i.code,
      numero: i.numero,
      titre: i.title?.trim() || "Sans titre",
      categoryKey,
      marque: i.brands?.name ?? null,
      taille: i.size_label,
      couleur: i.color,
      mesures: [...(i.item_measurements ?? [])]
        .sort((x, y) => (x.measure_definitions?.sort_order ?? 0) - (y.measure_definitions?.sort_order ?? 0))
        .flatMap((m) => (m.measure_definitions ? [{ label: m.measure_definitions.label, cm: Number(m.value_cm) }] : [])),
      refus: sansMannequin(categoryKey) ?? (vraies.length ? null : "Ajoutez d’abord ses photos."),
      photos: vraies.slice(0, 8).map((p) => ({ id: p.id, url: signed.get(p.thumb_path) ?? null })),
      ...avantArriere(vraies.slice(0, 8)),
      aRegarder: aRegarder(vraies.slice(0, 8)),
      apercus: (apercus.get(i.id) ?? []).map((a) => ({ id: a.id, url: signed.get(a.path) ?? null, differences: a.differences })),
      champs: (resolveCategory(categoryKey)?.measures ?? []).map((key) => ({ key, label: MEASURE_LABELS[key] })),
      valeurs: Object.fromEntries((i.item_measurements ?? []).flatMap((m) => (m.measure_definitions?.key ? [[m.measure_definitions.key, Number(m.value_cm)]] : []))),
      demande: etatDemande(lireDemande(i.mannequin)),
      dansAnnonce: siennes.some((p) => isMannequin(p.retouch)),
    };
  });
  return { articles, prompt: reglages?.mannequin_prompt ?? PROMPT_MANNEQUIN, pret: true };
}

/** Une demande prise depuis trois heures sans image revenue n'aboutira plus : on peut la refaire. */
const etatDemande = (d: Demande | null): ArticleMannequin["demande"] =>
  d && { at: d.at, etat: d.rate || (d.pris && Date.now() - Date.parse(d.pris) > 3 * 3_600_000) ? "rate" : d.pris ? "cours" : "attente" };

/** Réécrit la demande d'un article, sans toucher à ses aperçus. */
const ecrireDemande = ({ supabase }: Contexte, item: { id: string; mannequin: Json | null }, d: Demande | null) => {
  const tout = [...lireApercus(item.mannequin), ...(d ? [d] : [])];
  return supabase.from("items").update({ mannequin: tout.length ? (tout as unknown as Json) : null }).eq("id", item.id);
};

/** Depuis le téléphone : ces articles partiront au Gemini de la personne dès que son PC les verra. */
export async function demanderMannequin(c: Contexte, liste: { id: string; photos: string[] }[]): Promise<{ error?: string }> {
  const ids = liste.map((d) => d.id);
  const [{ data: items, error }, { data: photos }] = await Promise.all([
    c.supabase.from("items").select("id, mannequin").in("id", ids).is("deleted_at", null),
    c.supabase.from("photos").select("id, item_id").in("item_id", ids).neq("state", "corbeille").limit(1000),
  ]);
  if (error || !items?.length) return { error: error ? MANNEQUIN_NOT_READY : "Article introuvable." };
  const at = new Date().toISOString();
  const faits = await Promise.all(
    items.map((i) => {
      const siennes = liste.find((d) => d.id === i.id)!.photos.filter((p) => photos?.some((x) => x.id === p && x.item_id === i.id));
      return siennes.length ? ecrireDemande(c, i, { demande: true, at, photos: siennes.slice(0, 2), pris: null, rate: false }) : { error: true };
    }),
  );
  return faits.some((f) => f.error) ? { error: "Certains articles ne sont pas partis, réessayez." } : {};
}

const DEMANDES = JSON.stringify([{ demande: true }]);

/** Le PC prend les demandes en attente, avec les mesures et la taille du moment. */
export async function prendreDemandes(c: Contexte) {
  const { data } = await c.supabase.from("items").select("id, code, mannequin").is("deleted_at", null).contains("mannequin", DEMANDES).limit(200);
  const attente = (data ?? []).flatMap((i) => {
    const d = lireDemande(i.mannequin);
    return d && !d.pris && !d.rate ? [{ item: i, d }] : [];
  }).slice(0, 50);
  if (!attente.length) return { objets: [], prompt: "" };
  const r = await listerMannequin(attente.map((x) => x.item.code));
  const pris = new Date().toISOString();
  const objets = (
    await Promise.all(
      attente.map(async ({ item, d }) => {
        const a = r?.articles.find((x) => x.id === item.id);
        const photos = d.photos.filter((p) => a?.photos.some((x) => x.id === p));
        const bon = !!a && !a.refus && photos.length > 0;
        const { error } = await ecrireDemande(c, item, { ...d, pris, rate: !bon });
        return bon && !error ? [{ id: a.id, nom: a.titre, source: "mannequin" as const, photos, texte: texteMannequin(r!.prompt, a) }] : [];
      }),
    )
  ).flat();
  return { objets, prompt: r?.prompt ?? "" };
}

/** « rate » : Gemini n'a pas rendu d'image. « attente » : l'envoi n'a pas pu partir, le PC réessaiera. « oublier » : la personne annule. */
export async function noterDemandes(c: Contexte, ids: string[], fin: "rate" | "attente" | "oublier") {
  const { data } = await c.supabase.from("items").select("id, mannequin").in("id", ids);
  await Promise.all(
    (data ?? []).map((i) => {
      const d = lireDemande(i.mannequin);
      return d ? ecrireDemande(c, i, fin === "oublier" ? null : { ...d, pris: fin === "attente" ? null : d.pris, rate: fin === "rate" }) : null;
    }),
  );
}

/** La photo de face et la photo de dos où l'on voit le vêtement en entier. Un article absent de la réponse n'a pas pu être regardé. */
export async function regarderPhotos({ supabase }: Contexte, itemIds: string[]): Promise<Record<string, { avant: string | null; arriere: string | null }>> {
  const { data: photos } = await supabase.from("photos").select("id, item_id, view, retouch, thumb_path, display_path").in("item_id", itemIds).neq("state", "corbeille").order("sort_order").limit(1000);
  const depot = supabase.storage.from("photos");
  const trouves = await Promise.all(
    itemIds.map(async (itemId) => {
      try {
        const siennes = photosUtiles((photos ?? []).filter((p) => p.item_id === itemId && p.display_path && !isMannequin(p.retouch))).slice(0, 8);
        if (!siennes.length) return [];
        const images = await Promise.all(
          siennes.map(async (p) => {
            const { data } = await depot.download(p.thumb_path ?? p.display_path!);
            if (!data) throw new Error("photo illisible");
            return { mimeType: data.type === "image/jpeg" ? "image/jpeg" : "image/webp", base64: Buffer.from(await data.arrayBuffer()).toString("base64") };
          }),
        );
        const { face, dos } = await trouverEntieres(images);
        return [[itemId, { avant: face === null ? null : siennes[face].id, arriere: dos === null ? null : siennes[dos].id }] as const];
      } catch (e) {
        console.error("photos entières:", e);
        return [];
      }
    }),
  );
  return Object.fromEntries(trouves.flat());
}

const fichiers = (a: Apercu) => [a.path, a.thumb];

/** Les images rendues par Gemini (la face, puis le dos) : contrôlées, puis gardées en aperçu à la place des précédentes. */
export async function rangerMannequin({ supabase, accountId }: Contexte, itemId: string, photoIds: string[], images: { image: Buffer; vignette: Buffer }[]) {
  const { data: item, error: lecture } = await supabase.from("items").select("id, mannequin, categories(key)").eq("id", itemId).is("deleted_at", null).maybeSingle();
  if (lecture) return { error: MANNEQUIN_NOT_READY };
  if (!item) return { error: "Article introuvable." };
  const refus = sansMannequin(item.categories?.key ?? null);
  if (refus) return { error: refus };

  const depot = supabase.storage.from("photos");
  const { data: photos } = photoIds.length ? await supabase.from("photos").select("display_path").in("id", photoIds.slice(0, 2)).eq("item_id", itemId) : { data: [] };
  const vraies = (
    await Promise.all(
      (photos ?? []).map(async (p) => {
        const { data } = p.display_path ? await depot.download(p.display_path) : { data: null };
        return data ? [{ mimeType: data.type === "image/jpeg" ? "image/jpeg" : "image/webp", base64: Buffer.from(await data.arrayBuffer()).toString("base64") }] : [];
      }),
    )
  ).flat();
  const at = new Date().toISOString();
  const apercus = await Promise.all(
    images.map(async ({ image }): Promise<Apercu> => {
      // Un contrôle qui n'aboutit pas ne fait pas perdre l'image : la page dit alors de comparer soi-même.
      const differences = vraies.length
        ? await compareMannequin(vraies, { mimeType: "image/jpeg", base64: image.toString("base64") }).catch((e) => {
            console.error("contrôle mannequin:", e);
            return null;
          })
        : null;
      const id = randomUUID();
      return { id, path: `${accountId}/${id}/display.jpg`, thumb: `${accountId}/${id}/thumb.jpg`, at, differences: differences?.slice(0, 5) ?? null };
    }),
  );
  const envois = await Promise.all(
    apercus.flatMap((a, k) => [
      depot.upload(a.path, images[k].image, { contentType: "image/jpeg" }),
      depot.upload(a.thumb, images[k].vignette, { contentType: "image/jpeg" }),
    ]),
  );
  const rate = envois.some((e) => e.error) || !!(await supabase.from("items").update({ mannequin: apercus as unknown as Json }).eq("id", itemId)).error;
  const enTrop = (rate ? apercus : lireApercus(item.mannequin)).flatMap(fichiers);
  if (enTrop.length) await depot.remove(enTrop);
  return rate ? { error: "Image non enregistrée, réessayez." } : { ok: true };
}

/** Ce qui reste à choisir, une fois cette image ajoutée ou jetée. */
const reste = (raw: unknown, id: string) => {
  const d = lireDemande(raw);
  const autres = [...lireApercus(raw).filter((a) => a.id !== id), ...(d ? [d] : [])];
  return autres.length ? (autres as unknown as Json) : null;
};

/** L'aperçu entre dans les photos de l'article, tout à la fin, marqué « image IA ». La face et le dos créés ensemble restent ensemble. */
export async function ajouterMannequin({ supabase, accountId }: Contexte, itemId: string, apercuId: string): Promise<{ error?: string }> {
  const { data: item } = await supabase.from("items").select("mannequin").eq("id", itemId).is("deleted_at", null).maybeSingle();
  const apercus = lireApercus(item?.mannequin);
  const a = apercus.find((x) => x.id === apercuId);
  if (!a) return { error: "Cette image n’est plus là, rechargez la page." };
  const { data: photos } = await supabase.from("photos").select("id, retouch, sort_order").eq("item_id", itemId).neq("state", "corbeille");
  if (!(photos ?? []).some((p) => !isMannequin(p.retouch))) return { error: "Ajoutez d’abord vos vraies photos." };
  const { data: fichier } = await supabase.storage.from("photos").download(a.path);
  if (!fichier) return { error: "Cette image n’est plus là, refaites-la." };
  const octets = Buffer.from(await fichier.arrayBuffer());

  const { error } = await supabase.from("photos").insert({
    id: a.id,
    account_id: accountId,
    item_id: itemId,
    state: "attribuee",
    sort_order: Math.max(-1, ...(photos ?? []).map((p) => p.sort_order ?? -1)) + 1,
    original_filename: "mannequin-ia.jpg",
    original_bytes: octets.length,
    original_sha256: createHash("sha256").update(octets).digest("hex"),
    taken_at_source: "absente",
    date_status: "absente",
    display_path: a.path,
    display_bytes: octets.length,
    thumb_path: a.thumb,
    retouch: { mannequin: true, at: a.at },
  });
  if (error) return { error: "Photo non ajoutée, réessayez." };
  await supabase.from("items").update({ mannequin: reste(item?.mannequin, a.id) }).eq("id", itemId);
  // Les images IA d'un essai précédent laissent leur place.
  const anciennes = (photos ?? []).filter((p) => isMannequin(p.retouch) && (p.retouch as { at?: unknown }).at !== a.at).map((p) => p.id);
  if (anciennes.length)
    await supabase.from("photos").update({ item_id: null, state: "corbeille", sort_order: null, trashed_at: new Date().toISOString(), trash_reason: "remplacée par une nouvelle image IA" }).in("id", anciennes);
  return {};
}

export async function jeterMannequin({ supabase }: Contexte, itemId: string, apercuId: string): Promise<{ error?: string }> {
  const { data: item } = await supabase.from("items").select("mannequin").eq("id", itemId).maybeSingle();
  const apercus = lireApercus(item?.mannequin);
  const a = apercus.find((x) => x.id === apercuId);
  if (!a) return {};
  const { error } = await supabase.from("items").update({ mannequin: reste(item?.mannequin, a.id) }).eq("id", itemId);
  if (error) return { error: "Image non jetée, réessayez." };
  await supabase.storage.from("photos").remove(fichiers(a));
  return {};
}
