import "server-only";

import { createClient } from "@/lib/supabase/server";
import { retouchPathsOf, signPhotoPaths } from "./queries";
import { retouchState } from "@/lib/photos/retouch";
import type { Json } from "@/lib/supabase/database.types";
import { missingForPublish, normalizePublishSettings, planPublishing, type PublishSettings } from "@/lib/domain/publish-plan";
import { lifecycleKey, lifecycleProposal, parseLifecycleRules, type LifecycleProposal, type LifecycleRule } from "@/lib/domain/lifecycle";
import { resolveLevels } from "@/lib/domain/pricing";
import { findSimilar, type SimilarCandidate } from "@/lib/domain/similar";
import { STOCK_VIEWS } from "@/lib/domain/stages";
import { photoCheckSentence } from "@/lib/domain/photo-check";
import { getPhotoChecks } from "./photo-checks";
import type { ItemStatus } from "@/lib/domain/status";

/**
 * Lectures pour la publication : planning, cycle de vie, articles semblables.
 * Si la mise à jour de la base (ajout-publication.sql) n'est pas encore
 * faite, les réglages par défaut sont utilisés et rien ne casse.
 */

const TZ = "Europe/Paris";
const CREATION = STOCK_VIEWS.find((v) => v.id === "creation")!.statuses as ItemStatus[];
const ON_SALE = STOCK_VIEWS.find((v) => v.id === "vente")!.statuses as ItemStatus[];

export interface PublishingSettings {
  publish: PublishSettings;
  lifecycle: LifecycleRule[];
  /** Faux tant que la base n'a pas les nouvelles colonnes. */
  dbReady: boolean;
}

export async function getPublishingSettings(): Promise<PublishingSettings> {
  const supabase = await createClient();
  const fallback = { publish: normalizePublishSettings(null), lifecycle: parseLifecycleRules(null), dbReady: false };
  if (!supabase) return fallback;
  const { data, error } = await supabase
    .from("account_settings")
    .select("publish_per_day, publish_time, publish_days, lifecycle_rules")
    .limit(1)
    .maybeSingle();
  if (error || !data) return fallback;
  return { publish: normalizePublishSettings(data), lifecycle: parseLifecycleRules(data.lifecycle_rules), dbReady: true };
}

/** Début du jour (Paris) en ISO, pour compter ce qui a été publié aujourd'hui. */
function startOfTodayIso(nowMs: number): string {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));
  // Minuit à Paris : on part de minuit UTC et on corrige de l'écart du moment.
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" })
    .formatToParts(new Date(nowMs))
    .find((p) => p.type === "timeZoneName")
    ?.value.replace("GMT", "");
  const sign = offset?.startsWith("-") ? "-" : "+";
  const hours = Math.abs(Number(offset || 0));
  return new Date(`${d}T00:00:00${sign}${String(hours).padStart(2, "0")}:00`).toISOString();
}

export interface PlanItem {
  id: string;
  code: string;
  title: string | null;
  priceCents: number | null;
  status: ItemStatus;
  thumbUrl: string | null;
  missing: string[];
  /** « Il manque le dos… » quand des photos sont à compléter, sinon null. */
  photoNote: string | null;
  /** Photo principale, pour proposer sa retouche ; null tant que la base n'a pas la colonne « retouch ». */
  mainPhoto: { id: string; name: string; displayPath: string | null; originalUrl: string | null; retouch: Json | null } | null;
}

export async function getPublishPlan() {
  const supabase = await createClient();
  if (!supabase) return null;
  const nowMs = Date.now();
  const [settings, items, today] = await Promise.all([
    getPublishingSettings(),
    supabase
      .from("items")
      .select("id, code, title, status, current_price_cents, item_number, categories(key), main_photo:photos!items_main_photo_fk(id, thumb_path, display_path, original_filename), photos!photos_item_id_fkey(count)")
      .is("deleted_at", null)
      .in("status", CREATION)
      .order("item_number")
      .limit(500),
    supabase.from("listings").select("id", { count: "exact", head: true }).gte("listed_at", startOfTodayIso(nowMs)),
  ]);
  if (items.error) throw items.error;
  const mainIds = (items.data ?? []).flatMap((r) => (r.main_photo?.id ? [r.main_photo.id] : []));
  // Colonne « retouch » absente tant que ajout-retouche.sql n'a pas été lancé : on fait sans.
  const retouchRows = mainIds.length ? await supabase.from("photos").select("id, retouch").in("id", mainIds) : { data: [], error: null };
  const retouchReady = !retouchRows.error;
  const retouchById = new Map((retouchRows.data ?? []).map((p) => [p.id, p.retouch]));
  const retouchedThumb = (photo: { id: string; display_path: string | null } | null) =>
    photo?.display_path && retouchState(retouchById.get(photo.id)) === "done" ? retouchPathsOf(photo.display_path).thumb : null;
  const [signed, checks] = await Promise.all([
    signPhotoPaths(
      supabase,
      (items.data ?? []).flatMap((r) => [r.main_photo?.thumb_path ?? null, r.main_photo?.display_path ?? null, retouchedThumb(r.main_photo)]),
    ),
    getPhotoChecks(supabase, (items.data ?? []).map((r) => r.id)),
  ]);
  const rows: PlanItem[] = (items.data ?? []).map((r) => {
    const check = checks.get(r.id);
    const photoNote = check?.needsWork ? photoCheckSentence(check) : null;
    const missing = missingForPublish({ title: r.title, priceCents: r.current_price_cents, photoCount: r.photos?.[0]?.count ?? 0, categoryKey: r.categories?.key ?? null });
    if (photoNote) missing.push("photos à compléter");
    return {
      id: r.id,
      code: r.code,
      title: r.title,
      priceCents: r.current_price_cents,
      status: r.status,
      thumbUrl: (retouchedThumb(r.main_photo) && signed.get(retouchedThumb(r.main_photo)!)) || (r.main_photo?.thumb_path ? (signed.get(r.main_photo.thumb_path) ?? null) : null),
      missing,
      photoNote,
      mainPhoto:
        retouchReady && r.main_photo?.display_path
          ? {
              id: r.main_photo.id,
              name: r.main_photo.original_filename,
              displayPath: r.main_photo.display_path,
              originalUrl: signed.get(r.main_photo.display_path) ?? null,
              retouch: (retouchById.get(r.main_photo.id) ?? null) as Json | null,
            }
          : null,
    };
  });
  const ready = rows.filter((r) => r.missing.length === 0);
  const notReady = rows.filter((r) => r.missing.length > 0);
  const publishedToday = today.count ?? 0;
  const plan = planPublishing(ready, settings.publish, { nowMs, publishedToday, timeZone: TZ, horizon: 7 });
  return { settings, plan, notReady, publishedToday, readyCount: ready.length };
}

export interface LifecycleRow {
  itemId: string;
  code: string;
  title: string | null;
  priceCents: number | null;
  listingId: string;
  listedAt: string;
  proposal: LifecycleProposal;
  thumbUrl: string | null;
}

/** Articles en vente dont une étape du cycle de vie est à proposer aujourd'hui. */
export async function getLifecycleToDo(): Promise<{ rows: LifecycleRow[]; rules: LifecycleRule[]; dbReady: boolean } | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const nowMs = Date.now();
  const [settings, margin, items] = await Promise.all([
    getPublishingSettings(),
    supabase.from("account_settings").select("min_margin_cents").limit(1).maybeSingle(),
    supabase
      .from("items")
      .select(
        "id, code, title, current_price_cents, target_price_cents, floor_price_cents, purchase_price_cents, main_photo:photos!items_main_photo_fk(thumb_path), listings(id, listed_at, ended_at)",
      )
      .is("deleted_at", null)
      .eq("status", "publie")
      .limit(500),
  ]);
  if (items.error) throw items.error;
  const minMargin = margin.data?.min_margin_cents ?? 0;
  const open = (items.data ?? [])
    .map((i) => ({ i, l: (i.listings ?? []).filter((l) => !l.ended_at).sort((a, b) => b.listed_at.localeCompare(a.listed_at))[0] }))
    .filter((x) => !!x.l);
  const keys = open.map((x) => x.l.id);
  const { data: rem } = keys.length
    ? await supabase.from("reminders").select("dedupe_key, status, due_at").like("dedupe_key", "cycle:%").in("status", ["fait", "annule", "reporte"])
    : { data: [] as { dedupe_key: string; status: string; due_at: string }[] };
  const byKey = new Map((rem ?? []).map((r) => [r.dedupe_key, r]));

  const rows: LifecycleRow[] = [];
  for (const { i, l } of open) {
    const closed = new Set<number>();
    const snoozed = new Map<number, number>();
    for (const r of settings.lifecycle) {
      const hit = byKey.get(lifecycleKey(l.id, r.day));
      if (!hit) continue;
      if (hit.status === "reporte") snoozed.set(r.day, Date.parse(hit.due_at));
      else closed.add(r.day);
    }
    const floor =
      i.current_price_cents != null
        ? resolveLevels({ listed: i.current_price_cents, target: i.target_price_cents, floor: i.floor_price_cents, purchase: i.purchase_price_cents, minMargin }).floor
        : null;
    const proposal = lifecycleProposal({ listedAt: l.listed_at, nowMs, rules: settings.lifecycle, state: { closed, snoozed }, priceCents: i.current_price_cents, floorCents: floor });
    if (proposal) rows.push({ itemId: i.id, code: i.code, title: i.title, priceCents: i.current_price_cents, listingId: l.id, listedAt: l.listed_at, proposal, thumbUrl: i.main_photo?.thumb_path ?? null });
  }
  const signed = await signPhotoPaths(supabase, rows.map((r) => r.thumbUrl));
  for (const r of rows) r.thumbUrl = r.thumbUrl ? (signed.get(r.thumbUrl) ?? null) : null;
  rows.sort((a, b) => b.proposal.age - a.proposal.age);
  return { rows, rules: settings.lifecycle, dbReady: settings.dbReady };
}

/** Articles du stock qui ressemblent à celui-ci (même catégorie, taille voisine…). */
export async function getSimilarItems(itemId: string) {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("items")
    .select("id, code, title, size_label, color, current_price_cents, status, brands(name), categories(key), listings(external_url, ended_at)")
    .is("deleted_at", null)
    .in("status", [...CREATION, ...ON_SALE])
    .limit(800);
  const all: SimilarCandidate[] = (data ?? []).map((r) => ({
    id: r.id,
    code: r.code,
    title: r.title,
    categoryKey: r.categories?.key ?? null,
    size: r.size_label,
    brand: r.brands?.name ?? null,
    color: r.color,
    priceCents: r.current_price_cents,
    online: ON_SALE.includes(r.status),
    url: (r.listings ?? []).find((l) => !l.ended_at)?.external_url ?? null,
  }));
  const target = all.find((c) => c.id === itemId);
  if (!target) {
    const { data: t } = await supabase.from("items").select("id, code, title, size_label, color, current_price_cents, brands(name), categories(key)").eq("id", itemId).maybeSingle();
    if (!t) return [];
    return findSimilar(
      { id: t.id, code: t.code, title: t.title, categoryKey: t.categories?.key ?? null, size: t.size_label, brand: t.brands?.name ?? null, color: t.color, priceCents: t.current_price_cents, online: false },
      all,
    );
  }
  return findSimilar(target, all);
}

/** Pour le tableau de bord : combien à publier aujourd'hui, combien d'étapes de cycle de vie. */
export async function getPublishingSummary() {
  const [plan, cycle] = await Promise.all([getPublishPlan().catch(() => null), getLifecycleToDo().catch(() => null)]);
  const today = plan?.plan.days.find((d) => d.isToday);
  return {
    toPublishToday: today?.items.length ?? 0,
    /** Annonces prêtes (titre, prix, catégorie, photo), quel que soit le statut. */
    ready: plan?.readyCount ?? 0,
    time: plan?.settings.publish.time ?? "17:00",
    lifecycle: cycle?.rows.length ?? 0,
  };
}
