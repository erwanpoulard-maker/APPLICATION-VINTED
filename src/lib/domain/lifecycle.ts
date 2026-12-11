/**
 * Cycle de vie d'une annonce, en rappels : à J+7 l'application propose une
 * baisse, à J+14 de republier soi-même, etc. Elle ne touche jamais à Vinted :
 * l'utilisateur change le prix ou republie lui-même, puis clique « Fait ».
 */

export type LifecycleAction = "baisse" | "republier";

export interface LifecycleRule {
  day: number;
  action: LifecycleAction;
  /** Baisse proposée, en % du prix affiché. */
  percent?: number;
}

export const DEFAULT_LIFECYCLE: LifecycleRule[] = [
  { day: 7, action: "baisse", percent: 10 },
  { day: 14, action: "republier" },
  { day: 21, action: "baisse", percent: 10 },
];

/** Lit les règles enregistrées ; ignore ce qui est illisible. */
export function parseLifecycleRules(raw: unknown): LifecycleRule[] {
  if (!Array.isArray(raw)) return DEFAULT_LIFECYCLE;
  const rules: LifecycleRule[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const day = Number((r as { day?: unknown }).day);
    const action = (r as { action?: unknown }).action;
    if (!Number.isInteger(day) || day < 1 || day > 365) continue;
    if (action === "baisse") {
      const percent = Number((r as { percent?: unknown }).percent);
      if (!(percent > 0 && percent <= 50)) continue;
      rules.push({ day, action, percent });
    } else if (action === "republier") rules.push({ day, action });
  }
  return rules.sort((a, b) => a.day - b.day).filter((r, i, all) => i === 0 || all[i - 1].day !== r.day);
}

/** Clé du rappel en base : une seule ligne par annonce et par étape. */
export const lifecycleKey = (listingId: string, day: number) => `cycle:${listingId}:${day}`;

export interface LifecycleState {
  /** Étapes faites ou écartées. */
  closed: Set<number>;
  /** Étapes reportées : jusqu'à quand (ms). */
  snoozed: Map<number, number>;
}

export interface LifecycleProposal {
  rule: LifecycleRule;
  /** Jours depuis la mise en vente. */
  age: number;
  /** Prix proposé (baisse), arrondi à l'euro, jamais sous le plancher. */
  suggestedCents: number | null;
  /** Déjà au plancher : la baisse n'est pas possible. */
  atFloor: boolean;
}

const DAY = 86_400_000;

/**
 * L'étape à proposer maintenant, ou null. Seule la plus récente étape échue
 * compte : si J+7 n'a pas été traitée à J+14, on propose J+14.
 */
export function lifecycleProposal(input: {
  listedAt: string;
  nowMs: number;
  rules: LifecycleRule[];
  state: LifecycleState;
  priceCents: number | null;
  floorCents: number | null;
}): LifecycleProposal | null {
  const age = Math.floor((input.nowMs - Date.parse(input.listedAt)) / DAY);
  const due = input.rules.filter((r) => r.day <= age);
  const rule = due.at(-1);
  if (!rule || input.state.closed.has(rule.day)) return null;
  const until = input.state.snoozed.get(rule.day);
  if (until != null && until > input.nowMs) return null;

  if (rule.action !== "baisse" || input.priceCents == null) return { rule, age, suggestedCents: null, atFloor: false };
  const raw = Math.floor((input.priceCents * (1 - (rule.percent ?? 10) / 100)) / 100) * 100;
  const floor = input.floorCents ?? 0;
  const suggested = Math.max(raw, Math.ceil(floor / 100) * 100);
  if (suggested >= input.priceCents) return { rule, age, suggestedCents: null, atFloor: true };
  return { rule, age, suggestedCents: suggested, atFloor: false };
}

export function ruleLabel(r: LifecycleRule): string {
  return r.action === "baisse" ? `J+${r.day} : proposer −${r.percent} %` : `J+${r.day} : proposer de republier`;
}
