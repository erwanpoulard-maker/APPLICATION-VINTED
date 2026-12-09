/**
 * Règle de la date de prise de vue (documentée, testée).
 *
 * 1. DateTimeOriginal + SubSecTimeOriginal + OffsetTimeOriginal → date « ok ».
 * 2. DateTimeOriginal sans décalage horaire → interprétée dans le fuseau du
 *    compte (Europe/Paris par défaut), marquée « ambigue ».
 * 3. À défaut, DateTimeDigitized (CreateDate) → marquée « ambigue ».
 * 4. Rien d'exploitable → pas de date, « absente » ou « invalide ».
 *    La photo attend une date manuelle : on n'invente jamais de date.
 *
 * Les dates du fichier Windows (création, modification, transfert) ne sont
 * jamais lues.
 */

export type DateSource = "exif_original" | "exif_digitized" | "manuelle" | "absente";
export type DateStatus = "ok" | "absente" | "invalide" | "ambigue" | "corrigee";

/** Valeurs EXIF sources, conservées telles quelles (chaînes brutes). */
export interface RawExifDates {
  DateTimeOriginal?: string;
  SubSecTimeOriginal?: string;
  OffsetTimeOriginal?: string;
  DateTimeDigitized?: string;
  SubSecTimeDigitized?: string;
  OffsetTimeDigitized?: string;
  Make?: string;
  Model?: string;
}

export interface ResolvedDate {
  /** Date retenue, en UTC (ISO 8601), ou null. */
  takenAt: string | null;
  source: DateSource;
  status: DateStatus;
  /** Raison lisible quand la date n'est pas « ok ». */
  note?: string;
}

const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/;
const OFFSET = /^([+-])(\d{2}):?(\d{2})$/;

interface LocalParts {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
  ms: number;
}

function parseExifLocal(value: string | undefined, subSec: string | undefined): LocalParts | "invalid" | null {
  if (value == null) return null;
  const trimmed = value.replace(/\0/g, "").trim();
  if (trimmed === "" || /^0{4}:0{2}:0{2}/.test(trimmed) || /^\s*:/.test(trimmed)) return null;
  const m = EXIF_DATE.exec(trimmed);
  if (!m) return "invalid";
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) {
    return "invalid";
  }
  // Vérifie que le jour existe (pas de 31 février).
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1) return "invalid";
  let ms = 0;
  const sub = subSec?.replace(/\0/g, "").trim();
  if (sub && /^\d+$/.test(sub)) ms = Math.round(Number(`0.${sub}`) * 1000);
  return { y, mo, d, h, mi, s, ms };
}

function parseOffsetMinutes(value: string | undefined): number | null {
  const m = value ? OFFSET.exec(value.trim()) : null;
  if (!m) return null;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3]));
}

/** Décalage (en minutes) d'un fuseau IANA à un instant donné. */
function zoneOffsetMinutes(timeZone: string, utcMillis: number): number {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p = Object.fromEntries(fmt.formatToParts(new Date(utcMillis)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(utcMillis / 1000) * 1000) / 60000);
}

function toUtc(parts: LocalParts, offsetMinutes: number): string {
  const local = Date.UTC(parts.y, parts.mo - 1, parts.d, parts.h, parts.mi, parts.s, parts.ms);
  return new Date(local - offsetMinutes * 60000).toISOString();
}

function localInZoneToUtc(parts: LocalParts, timeZone: string): string {
  const local = Date.UTC(parts.y, parts.mo - 1, parts.d, parts.h, parts.mi, parts.s, parts.ms);
  // Deux passes suffisent pour les changements d'heure.
  let guess = local - zoneOffsetMinutes(timeZone, local) * 60000;
  guess = local - zoneOffsetMinutes(timeZone, guess) * 60000;
  return new Date(guess).toISOString();
}

export function resolveTakenAt(raw: RawExifDates, fallbackTimeZone = "Europe/Paris"): ResolvedDate {
  const original = parseExifLocal(raw.DateTimeOriginal, raw.SubSecTimeOriginal);

  if (original && original !== "invalid") {
    const offset = parseOffsetMinutes(raw.OffsetTimeOriginal);
    if (offset != null) {
      return { takenAt: toUtc(original, offset), source: "exif_original", status: "ok" };
    }
    return {
      takenAt: localInZoneToUtc(original, fallbackTimeZone),
      source: "exif_original",
      status: "ambigue",
      note: `Fuseau horaire absent : heure interprétée en ${fallbackTimeZone}.`,
    };
  }

  const digitized = parseExifLocal(raw.DateTimeDigitized, raw.SubSecTimeDigitized);
  if (digitized && digitized !== "invalid") {
    const offset = parseOffsetMinutes(raw.OffsetTimeDigitized);
    return {
      takenAt: offset != null ? toUtc(digitized, offset) : localInZoneToUtc(digitized, fallbackTimeZone),
      source: "exif_digitized",
      status: "ambigue",
      note: "Date de prise de vue d'origine absente : date de numérisation utilisée.",
    };
  }

  if (original === "invalid" || digitized === "invalid") {
    return { takenAt: null, source: "absente", status: "invalide", note: "Date EXIF illisible." };
  }
  return { takenAt: null, source: "absente", status: "absente", note: "Aucune date de prise de vue dans le fichier." };
}
