import { describe, expect, it } from "vitest";
import { commitSession, uploadWithRetry, type CommitPhoto } from "./commit";
import { dejaRangees } from "./deja";
import type { EditableGroup } from "./group-edit";

/** Faux Supabase en mémoire : juste ce que commitSession utilise. */
function fakeSupabase({ sansNumero = false } = {}) {
  const tables: Record<string, Record<string, unknown>[]> = {
    account_members: [{ account_id: "acc" }],
    photo_imports: [],
    photos: [],
    brands: [],
    items: [],
    item_defects: [],
    categories: [],
    measure_definitions: [],
  };
  const uploads: string[] = [];
  let n = 0;
  const builder = (table: string) => {
    const rows = tables[table];
    let op: "select" | "insert" | "upsert" | "update" = "select";
    let payload: Record<string, unknown> | Record<string, unknown>[] = {};
    const filters: ((r: Record<string, unknown>) => boolean)[] = [];
    let single = false;
    const run = () => {
      if (sansNumero && table === "items" && op !== "select" && "numero" in payload)
        return { data: null, error: { code: "PGRST204", message: "Could not find the 'numero' column of 'items' in the schema cache" } };
      if (op === "insert" || op === "upsert") {
        const list = Array.isArray(payload) ? payload : [payload];
        const out = list.map((p) => {
          if (op === "upsert" && table === "brands") {
            const found = rows.find((r) => r.normalized === p.normalized);
            if (found) return found;
          }
          if (op === "upsert" && table === "categories") {
            const found = rows.find((r) => r.key === p.key);
            if (found) return found;
          }
          if (op === "upsert" && table === "photo_imports") {
            const found = rows.find((r) => r.client_batch_key === p.client_batch_key);
            if (found) return found;
          }
          const row: Record<string, unknown> = { id: `${table}-${++n}`, ...p };
          if (table === "items") row.code = `A-${String(rows.length + 1).padStart(4, "0")}`;
          rows.push(row);
          return row;
        });
        return { data: single ? out[0] : out, error: null };
      }
      const matched = rows.filter((r) => filters.every((f) => f(r)));
      if (op === "update") for (const r of matched) Object.assign(r, payload);
      return { data: single ? (matched[0] ?? null) : matched, error: null };
    };
    const q = {
      select: () => q,
      insert: (p: typeof payload) => ((op = "insert"), (payload = p), q),
      upsert: (p: typeof payload) => ((op = "upsert"), (payload = p), q),
      update: (p: Record<string, unknown>) => ((op = "update"), (payload = p), q),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), q),
      neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), q),
      not: (c: string, _op: string, v: unknown) => (filters.push((r) => (r[c] ?? null) !== v), q),
      order: () => q,
      limit: () => q,
      single: () => ((single = true), q),
      maybeSingle: () => ((single = true), q),
      then: (resolve: (v: unknown) => void) => resolve(run()),
    };
    return q;
  };
  const client = {
    from: builder,
    rpc: async () => ({ data: "acc", error: null }),
    storage: { from: () => ({ upload: async (path: string) => (uploads.push(path), { error: null }) }) },
  };
  return { client: client as never, tables, uploads };
}

const webp = () => new Blob(["x"], { type: "image/webp" });
const photo = (id: string): CommitPhoto => ({
  id,
  name: `${id}.HEIC`,
  bytes: 1000,
  date: { takenAt: "2026-12-09T07:00:00Z", source: "exif_original", status: "ok" },
  exif: { DateTimeOriginal: "2026:12:09 08:00:00" },
  versions: { analysis: new Blob(["j"], { type: "image/jpeg" }), display: webp(), thumb: webp(), width: 10, height: 10 },
});
const sha = (c: string) => c.repeat(64);
const group = (key: string, ids: string[], info?: EditableGroup["info"]): EditableGroup => ({ key, photoIds: ids, confidence: 0.9, source: "vision", notes: [], info });

describe("commitSession", () => {
  const ids = ["a", "b", "c"].map(sha);
  const photos = new Map(ids.map((id) => [id, photo(id)]));
  const tshirt = { type: "t-shirt", audience: null, color: "vert", brand: "Bisbee", size: "M", material: "100 % coton", distinctive: null, defects: ["petite tache"] };
  const input = () => ({
    photos,
    targets: [
      { group: group("g1", [ids[0], ids[1]], tshirt), itemId: null as string | null },
      { group: group("g2", [ids[2]]), itemId: null as string | null },
    ],
    categoryKeyFor: () => "f.vet.hauts.t_shirts",
  });

  it("envoie les photos, crée un article par vêtement pré-rempli et rattache les photos dans l'ordre", async () => {
    const { client, tables, uploads } = fakeSupabase();
    const r = await commitSession(client, input());
    expect(r.items).toHaveLength(2);
    expect(uploads).toHaveLength(6); // display + vignette pour 3 photos
    const item = tables.items[0];
    expect(item).toMatchObject({ title: "T-shirt Bisbee vert", size_label: "M / 38 / 10", color: "Vert", material: "100 % coton" });
    expect(tables.categories[0]).toMatchObject({ key: "f.vet.hauts.t_shirts", vinted_path: "Femmes > Vêtements > Hauts et t-shirts > T-shirts" });
    expect(item.category_id).toBe(tables.categories[0].id);
    expect(tables.item_defects).toEqual([expect.objectContaining({ description: "petite tache" })]);
    const first = tables.photos.filter((p) => p.item_id === item.id);
    expect(first.map((p) => p.sort_order)).toEqual([0, 1]);
    expect(first.every((p) => p.state === "attribuee")).toBe(true);
    expect(item.main_photo_id).toBe(first[0].id);
    // Jamais de GPS dans les EXIF conservées.
    expect(JSON.stringify(tables.photos)).not.toMatch(/GPS/i);
  });

  it("relancé après coup, ne renvoie aucune photo et ne recrée aucun article", async () => {
    const { client, tables, uploads } = fakeSupabase();
    await commitSession(client, input());
    const r = await commitSession(client, input());
    expect(uploads).toHaveLength(6);
    expect(tables.items).toHaveLength(2);
    expect(tables.photos).toHaveLength(3);
    // Pour la personne, ce sont toujours les deux articles de sa séance.
    expect(r.items.map((x) => x.created)).toEqual([true, true]);
  });

  it("garde le numéro écrit par la personne, et laisse les autres sans numéro", async () => {
    const { client, tables } = fakeSupabase();
    const i = input();
    i.targets[0].group.numero = "1.1";
    const r = await commitSession(client, i);
    expect(tables.items.map((x) => x.numero)).toEqual(["1.1", undefined]);
    expect(r.items.map((x) => x.numero)).toEqual(["1.1", null]);
    // Relancée avec le deuxième numéro tapé entre-temps : pas de doublon, le numéro arrive.
    i.targets[1].group.numero = "1.2";
    await commitSession(client, i);
    expect(tables.items.map((x) => x.numero)).toEqual(["1.1", "1.2"]);
  });

  it("crée l'article même si la base n'a pas encore la case du numéro", async () => {
    const { client, tables } = fakeSupabase({ sansNumero: true });
    const i = input();
    i.targets[0].group.numero = "1.1";
    const r = await commitSession(client, i);
    expect(r.items).toHaveLength(2);
    expect(tables.items).toHaveLength(2);
    expect(tables.photos.every((p) => p.item_id)).toBe(true);
  });

  it("rattache à un article saisi avant la séance au lieu d'en créer un", async () => {
    const { client, tables } = fakeSupabase();
    tables.items.push({ id: "existing", code: "A-0001", title: "Maillot" });
    const i = input();
    i.targets[1].itemId = "existing";
    await commitSession(client, i);
    expect(tables.items).toHaveLength(2);
    expect(tables.photos.find((p) => p.original_sha256 === ids[2])?.item_id).toBe("existing");
  });

  it("ajoute les photos à la fin d'un article déjà photographié sans changer sa photo principale", async () => {
    const { client, tables } = fakeSupabase();
    tables.items.push({ id: "old", code: "A-0001", title: "Jean", main_photo_id: "p0" });
    tables.photos.push({ id: "p0", item_id: "old", state: "attribuee", sort_order: 0, original_sha256: "z".repeat(64) });
    const i = input();
    i.targets[1].itemId = "old";
    await commitSession(client, i);
    expect(tables.photos.find((p) => p.original_sha256 === ids[2])).toMatchObject({ item_id: "old", sort_order: 1 });
    expect(tables.items.find((x) => x.id === "old")?.main_photo_id).toBe("p0");
  });

  it("refait un article avec les photos d'un article supprimé, au lieu de les lui rendre", async () => {
    const { client, tables } = fakeSupabase();
    await commitSession(client, input());
    const [supprime] = tables.items;
    supprime.deleted_at = "2026-12-28T20:20:00Z";
    const r = await commitSession(client, input());
    expect(tables.items).toHaveLength(3);
    expect(r.items.map((x) => x.itemId)).not.toContain(supprime.id);
    expect(tables.photos.filter((p) => p.item_id === supprime.id)).toEqual([]);
    // Restauré plus tard, l'ancien article ne montre pas la photo d'un autre.
    expect(supprime.main_photo_id).toBeNull();
  });

  it("une photo d'un article d'avant n'en bouge pas : les nouvelles rejoignent son article", async () => {
    const { client, tables, uploads } = fakeSupabase();
    tables.items.push({ id: "a", code: "A-0001", title: "Pull", main_photo_id: "pa" }, { id: "b", code: "A-0002", title: "Jean", main_photo_id: "pb" });
    tables.photos.push(
      { id: "pa", item_id: "a", state: "attribuee", sort_order: 0, original_sha256: ids[0], import_id: "avant" },
      { id: "pb", item_id: "b", state: "attribuee", sort_order: 0, original_sha256: ids[1], import_id: "avant" },
    );
    const i = input();
    i.targets = [{ group: group("g", ids), itemId: null }];
    const r = await commitSession(client, i);
    expect(uploads).toHaveLength(2);
    expect(tables.items).toHaveLength(2);
    expect(r.items).toMatchObject([{ itemId: "a", created: false, photoCount: 2 }]);
    expect(tables.photos.map((p) => p.item_id)).toEqual(["a", "b", "a"]);
    expect(tables.items.map((x) => x.main_photo_id)).toEqual(["pa", "pb"]);
  });
});

describe("dejaRangees", () => {
  it("reconnaît les photos déjà dans un article, pas celles d'un article supprimé", async () => {
    const lignes = [
      { original_sha256: "1", article: { numero: "A8", deleted_at: null } },
      { original_sha256: "2", article: { numero: null, deleted_at: null } },
      { original_sha256: "3", article: { numero: "A9", deleted_at: "2026-12-28" } },
    ];
    const q = { select: () => q, in: () => q, neq: () => q, not: async () => ({ data: lignes }) };
    expect(await dejaRangees({ from: () => q } as never, ["1", "2", "3", "4"])).toEqual(new Map([["1", "A8"], ["2", null]]));
  });
});

describe("uploadWithRetry", () => {
  const client = (failures: number) => {
    let calls = 0;
    const types: string[] = [];
    const supabase = {
      storage: {
        from: () => ({
          upload: async (_p: string, _b: Blob, o: { contentType: string }) => {
            calls++;
            types.push(o.contentType);
            return { error: calls <= failures ? { message: "Load failed" } : null };
          },
        }),
      },
    };
    return { supabase: supabase as unknown as Parameters<typeof uploadWithRetry>[0], calls: () => calls, types };
  };

  it("réessaie après une coupure et envoie le format réel (JPEG depuis l'iPhone)", async () => {
    const c = client(2);
    expect(await uploadWithRetry(c.supabase, "a/b/display.jpg", new Blob(["x"], { type: "image/jpeg" }), [0, 0])).toBeNull();
    expect(c.calls()).toBe(3);
    expect(c.types).toEqual(["image/jpeg", "image/jpeg", "image/jpeg"]);
  });

  it("abandonne après trois échecs et rend le message", async () => {
    const c = client(5);
    expect(await uploadWithRetry(c.supabase, "p", new Blob(["x"], { type: "image/webp" }), [0, 0])).toBe("Load failed");
    expect(c.calls()).toBe(3);
  });
});
