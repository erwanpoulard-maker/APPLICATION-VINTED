/**
 * « aujourd’hui à 12 h 58 », « hier à 23 h 05 », « le 9 décembre à 8 h 30 » :
 * une date comme on la dit, à l'heure de Paris.
 */
export function whenFr(date: Date, now: Date = new Date(), timeZone = "Europe/Paris"): string {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  const time = `${Number(parts.hour)} h ${parts.minute}`;
  const d = day(date);
  if (d === day(now)) return `aujourd’hui à ${time}`;
  if (d === day(new Date(now.getTime() - 86_400_000))) return `hier à ${time}`;
  const sameYear = d.slice(0, 4) === day(now).slice(0, 4);
  const label = new Intl.DateTimeFormat("fr-FR", { timeZone, day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) }).format(date);
  return `le ${label} à ${time}`;
}
