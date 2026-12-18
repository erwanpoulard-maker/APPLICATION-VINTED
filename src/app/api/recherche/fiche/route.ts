import { deepAnalysis } from "@/lib/sourcing/agents";
import { materialQuality } from "@/lib/sourcing/quality";
import { readSnapshot, summarize } from "@/lib/sourcing/vinted";
import { productForDeep, saveDeep } from "@/lib/sourcing/store";
import { handle } from "../_auth";

/** Agent « analyse approfondie » d'un produit : qualité matière par matière, marché, annonce. 1 à 2 minutes. */
export const maxDuration = 300;

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
    const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
    if (!id) return { error: "Produit inconnu." };
    const row = await productForDeep(id);
    if (!row) return { error: "Produit introuvable." };
    const snap = readSnapshot(row.vinted_snapshot);
    const v = snap ? summarize(snap) : null;
    const deep = await deepAnalysis({
      title: row.title,
      priceEur: row.temu_price_cents != null ? row.temu_price_cents / 100 : null,
      temuUrl: row.temu_url,
      imageUrl: row.image_url,
      specs: row.temu_specs,
      materialsSummary: (materialQuality(row.temu_specs) ?? materialQuality(row.materials))?.summary ?? null,
      vinted: v
        ? `${v.count} annonces, prix typique ${((v.typicalCents ?? 0) / 100).toFixed(2)} €, ${Math.round(v.newShare * 100)} % en neuf, ${v.favAvg ?? "?"} favoris par annonce (médiane)`
        : null,
    });
    await saveDeep(row, deep);
    return { ok: true };
  });
}
