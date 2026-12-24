/**
 * Dressing Vinted lu par l'extension (vues et favoris écrits sous chaque
 * annonce) : à quel article de Vendia correspond chaque annonce ? On ne devine
 * pas : au moindre doute, l'annonce est laissée de côté.
 */

const DAY = 24 * 3600 * 1000;

export interface ClosetItem {
  /** Numéro de l'annonce Vinted. */
  id: string;
  title: string;
  views: number;
  favorites: number | null;
  /** Mention posée par Vinted (« Vendu », « Réservé »…), vide si l'annonce est simplement en ligne. */
  label: string;
  /** Moment de la lecture (ms). */
  at: number;
}

export interface ClosetTarget {
  id: string;
  title: string | null;
  onSale: boolean;
  /** Numéro Vinted déjà connu pour la mise en ligne en cours. */
  vintedId: string | null;
}

const isCount = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 9_999_999;

/** Ce qui vient du navigateur est revérifié : numéros, chiffres, date de moins de 30 jours. */
export function cleanCloset(raw: unknown, nowMs: number): ClosetItem[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, ClosetItem>();
  for (const r of raw.slice(0, 1000)) {
    if (!r || typeof r !== "object") continue;
    const { id, title, views, favorites, label, at } = r as Record<string, unknown>;
    if (typeof id !== "string" || !/^\d{1,20}$/.test(id) || !isCount(views)) continue;
    if (typeof at !== "number" || at > nowMs + DAY || at < nowMs - 30 * DAY) continue;
    out.set(id, {
      id,
      title: typeof title === "string" ? title.slice(0, 200) : "",
      views,
      favorites: isCount(favorites) ? favorites : null,
      label: typeof label === "string" ? label.slice(0, 40) : "",
      at,
    });
  }
  return [...out.values()];
}

export function vintedIdOf(url: string | null | undefined): string | null {
  return url?.match(/\/items\/(\d+)/)?.[1] ?? null;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** 2 : même titre ; 1 : l'un prolonge l'autre (« … - Taille L » ajouté sur Vinted) ; 0 : autre chose. */
function likeness(a: string, b: string): 0 | 1 | 2 {
  if (a.length < 6 || b.length < 6) return 0;
  if (a === b) return 2;
  if (Math.min(a.length, b.length) < 15) return 0;
  return a.startsWith(`${b} `) || b.startsWith(`${a} `) ? 1 : 0;
}

/** Associe annonces et articles, un pour un. Vendues et brouillons sont ignorés. */
export function matchCloset<T extends ClosetTarget>(items: T[], closet: ClosetItem[]): { item: T; seen: ClosetItem }[] {
  const online = closet.filter((c) => !/^(vendu|sold|brouillon|draft)/i.test(c.label));
  const out: { item: T; seen: ClosetItem }[] = [];
  const byVintedId = new Map(items.filter((i) => i.vintedId).map((i) => [i.vintedId!, i]));
  const taken = new Set<T>();
  const rest: ClosetItem[] = [];
  for (const seen of online) {
    const item = byVintedId.get(seen.id);
    if (item) {
      taken.add(item);
      out.push({ item, seen });
    } else rest.push(seen);
  }

  const pool = items.filter((i) => !taken.has(i) && i.title).map((item) => ({ item, title: norm(item.title!) }));
  const claims = new Map<T, { seen: ClosetItem; score: number }[]>();
  for (const seen of rest) {
    const title = norm(seen.title);
    const scored = pool.map((p) => ({ item: p.item, score: likeness(p.title, title) })).filter((p) => p.score > 0);
    const best = Math.max(0, ...scored.map((p) => p.score));
    const winners = scored.filter((p) => p.score === best);
    if (winners.length !== 1) continue;
    claims.set(winners[0].item, [...(claims.get(winners[0].item) ?? []), { seen, score: best }]);
  }
  for (const [item, list] of claims) {
    const best = Math.max(...list.map((c) => c.score));
    const winners = list.filter((c) => c.score === best);
    if (winners.length === 1) out.push({ item, seen: winners[0].seen });
  }
  return out;
}

/**
 * Dans quelle boutique ranger un dressing ? Celle reliée à ce compte Vinted.
 * Avec une seule boutique pas encore reliée, c'est forcément la sienne.
 * Sinon on attend, pour ne jamais mélanger deux comptes.
 */
export function closetShop<T extends { vintedMemberId: string | null; active: boolean }>(memberId: string, shops: T[]): "ici" | T | null {
  const owner = shops.find((s) => s.vintedMemberId === memberId);
  if (owner) return owner.active ? "ici" : owner;
  if (shops.length === 0 || (shops.length === 1 && !shops[0].vintedMemberId)) return "ici";
  return null;
}
