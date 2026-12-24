import { readProductFacts } from "@/lib/sourcing/agents";
import { MAX_CAPTURES, readCaptures } from "@/lib/sourcing/listing";
import { sourcingContext } from "@/lib/sourcing/store";
import { handle } from "../_auth";

/** Captures d'un produit : les range sur le produit, puis l'IA y lit la matière, les dimensions, les tailles. */
export const maxDuration = 120;

const NOT_READY = "La base doit d’abord recevoir le fichier ajout-produit-vers-annonce.sql.";

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await request.json().catch(() => null)) as { id?: unknown; captures?: unknown } | null;
    const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
    const c = await sourcingContext();
    if (!id || !c) return { error: "Produit inconnu." };
    const { data: row, error } = await c.supabase.from("sourcing_products").select("captures").eq("id", id).maybeSingle();
    if (error) return { error: NOT_READY };
    if (!row) return { error: "Produit introuvable." };
    // Seulement des fichiers rangés dans le dossier de ce produit.
    const folder = `${c.accountId}/temu-${id}/`;
    const added = readCaptures(body?.captures).filter((x) => x.path.startsWith(folder) && !x.path.includes("..") && /^[0-9a-f]{64}$/.test(x.sha));
    const known = readCaptures(row.captures);
    const all = [...known, ...added.filter((a) => !known.some((k) => k.sha === a.sha))].slice(0, MAX_CAPTURES);
    const { error: saveError } = await c.supabase.from("sourcing_products").update({ captures: all.map((x) => ({ path: x.path, sha: x.sha })) }).eq("id", id);
    if (saveError) return { error: NOT_READY };
    const { data: signed } = await c.supabase.storage.from("photos").createSignedUrls(all.map((x) => x.path), 600);
    const urls = (signed ?? []).flatMap((s) => (s.signedUrl ? [s.signedUrl] : []));
    if (!urls.length) return { ok: true, read: false };
    // Les captures sont déjà rangées : une lecture ratée n'est pas une erreur bloquante.
    try {
      const facts = await readProductFacts(urls);
      await c.supabase.from("sourcing_products").update({ capture_facts: facts }).eq("id", id);
      return { ok: true, read: true };
    } catch (e) {
      console.error("captures produit:", e);
      return { ok: true, read: false };
    }
  });
}
