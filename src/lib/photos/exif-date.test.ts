import { describe, expect, it } from "vitest";
import { resolveTakenAt } from "./exif-date";
import { pickRawExif } from "./exif-read";

// Valeurs réelles lues sur IMG_8195.HEIC (iPhone 17 Pro, transférée par LocalSend).
const REAL = {
  DateTimeOriginal: "2026:12:09 08:29:47",
  SubSecTimeOriginal: "612",
  OffsetTimeOriginal: "+01:00",
  DateTimeDigitized: "2026:12:09 08:29:47",
  Make: "Apple",
  Model: "iPhone 17 Pro",
};

describe("resolveTakenAt", () => {
  it("utilise DateTimeOriginal + sous-secondes + décalage", () => {
    expect(resolveTakenAt(REAL)).toEqual({
      takenAt: "2026-12-09T07:29:47.612Z",
      source: "exif_original",
      status: "ok",
    });
  });

  it("sans décalage : heure de Paris, marquée ambiguë (hiver et été)", () => {
    const winter = resolveTakenAt({ DateTimeOriginal: "2026:12:09 08:29:47" });
    expect(winter.takenAt).toBe("2026-12-09T07:29:47.000Z");
    expect(winter.status).toBe("ambigue");
    const summer = resolveTakenAt({ DateTimeOriginal: "2026:07:01 10:00:00" });
    expect(summer.takenAt).toBe("2026-07-01T08:00:00.000Z");
  });

  it("se rabat sur la date de numérisation, marquée ambiguë", () => {
    const r = resolveTakenAt({ DateTimeDigitized: "2026:12:09 08:29:47", OffsetTimeDigitized: "+01:00" });
    expect(r).toMatchObject({ takenAt: "2026-12-09T07:29:47.000Z", source: "exif_digitized", status: "ambigue" });
  });

  it("n'invente jamais de date", () => {
    expect(resolveTakenAt({})).toMatchObject({ takenAt: null, status: "absente" });
    expect(resolveTakenAt({ DateTimeOriginal: "0000:00:00 00:00:00" })).toMatchObject({ takenAt: null, status: "absente" });
    expect(resolveTakenAt({ DateTimeOriginal: "2026:02:31 10:00:00" })).toMatchObject({ takenAt: null, status: "invalide" });
    expect(resolveTakenAt({ DateTimeOriginal: "hier" })).toMatchObject({ takenAt: null, status: "invalide" });
  });

  it("préfère l'original valide à la numérisation", () => {
    const r = resolveTakenAt({ ...REAL, DateTimeDigitized: "2020:01:01 00:00:00" });
    expect(r.source).toBe("exif_original");
  });
});

describe("pickRawExif", () => {
  it("ne garde que les champs utiles, jamais le GPS", () => {
    const raw = pickRawExif({
      DateTimeOriginal: { description: "2026:12:09 08:29:47", value: ["2026:12:09 08:29:47"] },
      OffsetTimeOriginal: { description: "+01:00" },
      GPSLatitude: { description: "47.59" },
      Model: { description: "iPhone 17 Pro" },
    });
    expect(raw).toEqual({ DateTimeOriginal: "2026:12:09 08:29:47", OffsetTimeOriginal: "+01:00", Model: "iPhone 17 Pro" });
    expect(JSON.stringify(raw)).not.toContain("47.59");
  });
});
