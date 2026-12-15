import { resolveCategory } from "@/lib/catalog/vinted";
/**
 * Planning de publication : répartit les annonces prêtes sur les prochains
 * jours (« 5 par jour à 17 h »). L'application ne publie rien : elle dit
 * lesquelles publier, et c'est l'utilisateur qui les met sur Vinted.
 * Le planning n'est pas enregistré : il est recalculé à chaque visite, dans
 * l'ordre des numéros, donc il suit tout seul ce qui a déjà été publié.
 */

export interface PublishSettings {
  perDay: number;
  /** « 17:00 » */
  time: string;
  /** 0 = dimanche … 6 = samedi. */
  days: number[];
}

export const DEFAULT_PUBLISH: PublishSettings = { perDay: 5, time: "17:00", days: [1, 2, 3, 4, 5, 6, 0] };

export interface PlanDay<T> {
  /** AAAA-MM-JJ (fuseau du compte). */
  date: string;
  weekday: number;
  isToday: boolean;
  /** Places encore libres ce jour-là (aujourd'hui : moins celles déjà publiées). */
  capacity: number;
  items: T[];
}

function parts(ms: number, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, weekday };
}

export function normalizePublishSettings(raw: Partial<{ publish_per_day: number; publish_time: string; publish_days: number[] }> | null | undefined): PublishSettings {
  const perDay = Number.isInteger(raw?.publish_per_day) && raw!.publish_per_day! >= 1 ? Math.min(50, raw!.publish_per_day!) : DEFAULT_PUBLISH.perDay;
  const time = raw?.publish_time && /^[0-2]\d:[0-5]\d$/.test(raw.publish_time) ? raw.publish_time : DEFAULT_PUBLISH.time;
  const days = Array.isArray(raw?.publish_days) && raw.publish_days.length ? [...new Set(raw.publish_days.filter((d) => d >= 0 && d <= 6))] : DEFAULT_PUBLISH.days;
  return { perDay, time, days: days.length ? days : DEFAULT_PUBLISH.days };
}

/**
 * Répartit `queue` (déjà dans l'ordre voulu) sur les `horizon` prochains jours
 * de publication. Ce qui ne rentre pas est renvoyé dans `later`.
 */
export function planPublishing<T>(
  queue: T[],
  settings: PublishSettings,
  opts: { nowMs: number; publishedToday: number; timeZone?: string; horizon?: number },
): { days: PlanDay<T>[]; later: T[] } {
  const tz = opts.timeZone ?? "Europe/Paris";
  const horizon = opts.horizon ?? 7;
  const days: PlanDay<T>[] = [];
  let rest = [...queue];
  // On avance d'un jour à la fois (midi UTC évite les changements d'heure).
  const start = parts(opts.nowMs, tz);
  let cursor = Date.parse(`${start.date}T12:00:00Z`);
  for (let i = 0; days.length < horizon && i < 60; i++, cursor += 86_400_000) {
    const { date, weekday } = parts(cursor, tz);
    if (!settings.days.includes(weekday)) continue;
    const isToday = date === start.date;
    const capacity = Math.max(0, settings.perDay - (isToday ? opts.publishedToday : 0));
    days.push({ date, weekday, isToday, capacity, items: rest.slice(0, capacity) });
    rest = rest.slice(capacity);
  }
  return { days, later: rest };
}

/**
 * Ce qui manque pour publier un article (vide = prêt).
 * Vinted refuse une annonce sans état, et sans taille pour une catégorie qui en
 * a : on les demande donc aussi, sinon l'article semblait prêt et bloquait sur Vinted.
 * `condition` et `sizeLabel` absents (undefined) = non vérifiés.
 */
export function missingForPublish(item: {
  title: string | null;
  priceCents: number | null;
  photoCount: number;
  categoryKey: string | null;
  condition?: string | null;
  sizeLabel?: string | null;
  needsSize?: boolean;
}): string[] {
  const missing: string[] = [];
  if (!item.title?.trim()) missing.push("titre");
  if (item.priceCents == null) missing.push("prix");
  if (item.photoCount === 0) missing.push("photos");
  if (!item.categoryKey) missing.push("catégorie");
  // Vinted n'accepte qu'une catégorie finale : « Manteaux » ou « Accessoires de mode » ne suffisent pas.
  else if (resolveCategory(item.categoryKey)?.isLeaf === false) missing.push("catégorie à préciser");
  if (item.condition === null) missing.push("état");
  if (item.needsSize && item.sizeLabel !== undefined && !item.sizeLabel?.trim()) missing.push("taille");
  return missing;
}

export const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
