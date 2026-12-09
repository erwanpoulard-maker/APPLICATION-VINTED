/** Classe les rappels par échéance, en jours calendaires (fuseau du compte). */

export type DueBucket = "en_retard" | "aujourdhui" | "a_venir";

function dayKey(ms: number, timeZone: string): string {
  // en-CA donne AAAA-MM-JJ, comparable comme une chaîne.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

export function dueBucket(dueAt: string, nowMs: number, timeZone = "Europe/Paris"): DueBucket {
  const due = dayKey(Date.parse(dueAt), timeZone);
  const today = dayKey(nowMs, timeZone);
  if (due < today) return "en_retard";
  if (due === today) return "aujourdhui";
  return "a_venir";
}
