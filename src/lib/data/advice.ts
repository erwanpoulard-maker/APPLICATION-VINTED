import "server-only";

import { DEFAULT_SHEETS } from "@/lib/advice/defaults";
import { ADVICE_THEMES } from "@/lib/advice/themes";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";

export interface AdviceSheet {
  slug: string;
  theme: string;
  title: string;
  summary: string;
  body: string;
  tags: string[];
  source: string | null;
  builtin: boolean;
  updatedAt: string | null;
}

export interface AdviceLibrary {
  sheets: AdviceSheet[];
  /**
   * true : les fiches viennent de la base et peuvent être modifiées.
   * false : la table n'existe pas encore (script SQL à lancer) ou la base
   * n'est pas branchée ; on affiche les fiches fournies, en lecture seule.
   */
  editable: boolean;
}

const DEFAULT_ORDER = new Map(DEFAULT_SHEETS.map((s, i) => [s.slug, (i + 1) * 10]));

function fromDefaults(): AdviceSheet[] {
  return DEFAULT_SHEETS.map((s) => ({ ...s, source: s.source ?? null, builtin: true, updatedAt: null }));
}

function themeRank(theme: string) {
  const i = ADVICE_THEMES.findIndex((t) => t.key === theme);
  return i === -1 ? ADVICE_THEMES.length : i;
}

/**
 * Toutes les fiches du compte. À chaque lecture, les fiches fournies par
 * l'application qui manquent sont ajoutées (jamais écrasées : une fiche
 * que le vendeur a modifiée reste telle quelle).
 */
export async function getAdviceLibrary(): Promise<AdviceLibrary> {
  const supabase = await createClient();
  if (!supabase) return { sheets: fromDefaults(), editable: false };

  // La limite change d'une lecture à l'autre : Next garde en mémoire deux lectures identiques d'une même page, la seconde resterait vide.
  const read = (limit = 1000) =>
    supabase.from("advice_sheets").select("slug, theme, title, summary, body, tags, source, builtin, sort_order, updated_at").limit(limit);
  let { data, error } = await read();
  if (error) return { sheets: fromDefaults(), editable: false };

  const have = new Set((data ?? []).map((r) => r.slug));
  const missing = DEFAULT_SHEETS.filter((s) => !have.has(s.slug));
  if (missing.length) {
    const accountId = await getCurrentAccountId();
    if (accountId) {
      await supabase.from("advice_sheets").upsert(
        missing.map((s) => ({
          account_id: accountId,
          slug: s.slug,
          theme: s.theme,
          title: s.title,
          summary: s.summary,
          body: s.body,
          tags: s.tags,
          source: s.source ?? null,
          builtin: true,
          sort_order: DEFAULT_ORDER.get(s.slug) ?? 0,
        })),
        { onConflict: "account_id,slug", ignoreDuplicates: true },
      );
      ({ data, error } = await read(999));
      if (error) return { sheets: fromDefaults(), editable: false };
    }
  }

  const sheets = (data ?? [])
    .sort((a, b) => themeRank(a.theme) - themeRank(b.theme) || a.sort_order - b.sort_order || a.title.localeCompare(b.title, "fr"))
    .map((r) => ({
      slug: r.slug,
      theme: r.theme,
      title: r.title,
      summary: r.summary,
      body: r.body,
      tags: r.tags ?? [],
      source: r.source,
      builtin: r.builtin,
      updatedAt: r.updated_at,
    }));
  return { sheets, editable: true };
}

export async function getAdviceSheet(slug: string): Promise<{ sheet: AdviceSheet | null; editable: boolean }> {
  const { sheets, editable } = await getAdviceLibrary();
  return { sheet: sheets.find((s) => s.slug === slug) ?? null, editable };
}

/** Fiches demandées, dans l'ordre demandé (pour la fiche article). */
export async function getAdviceSheets(slugs: string[]): Promise<AdviceSheet[]> {
  if (slugs.length === 0) return [];
  const supabase = await createClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("advice_sheets")
      .select("slug, theme, title, summary, body, tags, source, builtin, updated_at")
      .in("slug", slugs);
    if (!error && data && data.length) {
      const found = new Map(
        data.map((r) => [
          r.slug,
          { slug: r.slug, theme: r.theme, title: r.title, summary: r.summary, body: r.body, tags: r.tags ?? [], source: r.source, builtin: r.builtin, updatedAt: r.updated_at },
        ]),
      );
      const defaults = new Map(fromDefaults().map((s) => [s.slug, s]));
      return slugs.map((s) => found.get(s) ?? defaults.get(s)).filter((s): s is AdviceSheet => !!s);
    }
  }
  const defaults = new Map(fromDefaults().map((s) => [s.slug, s]));
  return slugs.map((s) => defaults.get(s)).filter((s): s is AdviceSheet => !!s);
}

export interface SeasonStockRow {
  code: string;
  title: string | null;
  category: string | null;
  /** true si l'article n'est pas encore en ligne (à préparer, prêt ou en pause). */
  offline: boolean;
}

/** Articles en stock (non vendus), pour les croiser avec le calendrier. Null si la base n'est pas branchée. */
export async function getStockForSeasons(): Promise<SeasonStockRow[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("items")
    .select("code, title, status, categories(vinted_path, name)")
    .is("deleted_at", null)
    .in("status", ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"]);
  if (error) return null;
  return (data ?? []).map((r) => ({
    code: r.code,
    title: r.title,
    category: r.categories?.vinted_path ?? r.categories?.name ?? null,
    offline: r.status !== "publie" && r.status !== "reserve",
  }));
}
