import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runVision, VisionError } from "./client";
import type { VisionResponse, VisionSegment } from "./types";

const photo = (id: string, takenAt: string | null = null) => ({ id, takenAt, analysis: new Blob([id]) });
const vetement = (indices: number[], garment: number, plus: Partial<VisionSegment> = {}): VisionSegment => ({
  indices,
  views: indices.map((_, i) => (i ? "dos" : "ensemble")),
  info: { type: `type ${garment}`, audience: null, color: null, brand: null, size: null, material: null, distinctive: null, defects: [] },
  confidence: 0.9,
  warnings: [],
  garment,
  ...plus,
});
const reponse = (corps: Partial<VisionResponse>) => Response.json({ segments: [], offTopic: [], ...corps });
const panne = (status: number) => Response.json({ error: { code: "erreur_modele", message: "occupé" } }, { status });

describe("envoi des photos à l'IA", () => {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  const envoye = (n: number) => JSON.parse(fetch.mock.calls[n][1].body as string) as { photos: { index: number; takenAt: string | null }[] };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetch);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fetch.mockReset();
  });

  it("redemande une fois quand le service est occupé ou le réseau coupé", async () => {
    fetch.mockResolvedValueOnce(panne(502)).mockResolvedValueOnce(reponse({ segments: [vetement([0, 1], 1)] }));
    const attente = runVision([photo("a"), photo("b")]);
    await vi.runAllTimersAsync();
    expect((await attente).groups.map((g) => g.photoIds)).toEqual([["a", "b"]]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("n'insiste pas plus, et ne redemande rien si la clé manque", async () => {
    fetch.mockRejectedValue(new TypeError("réseau"));
    const deux = runVision([photo("a")]).catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    expect(await deux).toBeInstanceOf(VisionError);
    expect(fetch).toHaveBeenCalledTimes(2);

    fetch.mockReset();
    fetch.mockResolvedValue(Response.json({ error: { code: "non_configure", message: "clé manquante" } }, { status: 503 }));
    await expect(runVision([photo("a")])).rejects.toMatchObject({ code: "non_configure" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("s'arrête quand la personne passe à autre chose", async () => {
    const stop = new AbortController();
    fetch.mockResolvedValue(panne(502));
    const attente = runVision([photo("a")], { signal: stop.signal }).catch((e: unknown) => e);
    stop.abort();
    await vi.runAllTimersAsync();
    expect(await attente).toMatchObject({ name: "AbortError" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("deux lots : le vêtement à cheval est relu, et le n° 1 du second n'est pas celui du premier", async () => {
    const photos = Array.from({ length: 26 }, (_, i) => photo(`p${i}`));
    const suite = (de: number, a: number) => Array.from({ length: a - de }, (_, i) => de + i);
    fetch
      .mockResolvedValueOnce(reponse({ segments: [vetement(suite(0, 20), 1), vetement(suite(20, 24), 2)] }))
      .mockResolvedValueOnce(reponse({ segments: [vetement(suite(20, 26), 1)] }));
    const r = await runVision(photos);
    expect(envoye(1).photos.map((p) => p.index)).toEqual(suite(20, 26));
    expect(r.groups.map((g) => g.photoIds.length)).toEqual([20, 6]);
  });

  it("accepte les photos sans heure", async () => {
    fetch.mockResolvedValue(reponse({ segments: [vetement([0, 1], 1)] }));
    expect((await runVision([photo("a", "2026-12-28T10:00:00Z"), photo("b")])).groups[0].photoIds).toEqual(["a", "b"]);
    expect(envoye(0).photos.map((p) => p.takenAt)).toEqual(["2026-12-28T10:00:00Z", null]);
  });
});
