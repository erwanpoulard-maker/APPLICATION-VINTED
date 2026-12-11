import { chainOf, parseJeanWritten, resolveCategory, sizesFor } from "@/lib/catalog/vinted";

/**
 * Articles semblables du stock, pour répondre à un acheteur qui écrit
 * « trop petit pour moi » ou « vous avez la même en bleu ? ».
 * Aucune IA : catégorie, taille, marque et couleur suffisent.
 */

export interface SimilarCandidate {
  id: string;
  code: string;
  title: string | null;
  categoryKey: string | null;
  size: string | null;
  brand: string | null;
  color: string | null;
  priceCents: number | null;
  /** En vente sur Vinted (sinon : encore en création, pas visible par l'acheteur). */
  online: boolean;
  url?: string | null;
}

export type SizeRelation = "meme" | "plus_grand" | "plus_petit" | "autre";

export interface SimilarItem extends SimilarCandidate {
  score: number;
  sizeRelation: SizeRelation;
  /** Ce qui les rapproche, en mots (« même catégorie, taille au-dessus »). */
  reasons: string[];
}

/** Rang d'une taille dans son système (W pour les jeans), ou null si inconnu. */
export function sizeRank(categoryKey: string | null | undefined, size: string | null | undefined): number | null {
  if (!size) return null;
  const cat = resolveCategory(categoryKey);
  if (cat?.sizes === "jeans") {
    const j = parseJeanWritten(size);
    return j ? j.w : null;
  }
  const list = sizesFor(categoryKey);
  const i = list.findIndex((s) => s === size);
  if (i >= 0) return i;
  // Système inconnu : on compare au moins les lettres courantes.
  const LETTERS = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
  const j = LETTERS.indexOf(size.split("/")[0].trim().toUpperCase());
  return j >= 0 ? j : null;
}

function relation(aCat: string | null, aSize: string | null, bCat: string | null, bSize: string | null): { rel: SizeRelation; gap: number | null } {
  if (aSize && bSize && aSize.trim().toLowerCase() === bSize.trim().toLowerCase()) return { rel: "meme", gap: 0 };
  const a = sizeRank(aCat, aSize);
  const b = sizeRank(bCat, bSize);
  if (a == null || b == null) return { rel: "autre", gap: null };
  if (a === b) return { rel: "meme", gap: 0 };
  return { rel: b > a ? "plus_grand" : "plus_petit", gap: Math.abs(b - a) };
}

const colorsOf = (c: string | null) =>
  (c ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

/** Classe les articles du stock du plus proche au plus lointain ; garde les vraiment proches. */
export function findSimilar(target: SimilarCandidate, candidates: SimilarCandidate[], limit = 6): SimilarItem[] {
  const tChain = chainOf(target.categoryKey);
  const out: SimilarItem[] = [];
  for (const c of candidates) {
    if (c.id === target.id) continue;
    const cChain = chainOf(c.categoryKey);
    // Jamais d'un rayon à l'autre (femme / homme / enfant) quand les deux sont connus.
    if (tChain[0] && cChain[0] && tChain[0] !== cChain[0]) continue;

    let score = 0;
    const reasons: string[] = [];
    const tLeaf = tChain.at(-1);
    const cLeaf = cChain.at(-1);
    if (tLeaf && tLeaf === cLeaf) {
      score += 5;
      reasons.push("même catégorie");
    } else if (tChain.length >= 3 && cChain.length >= 3 && tChain[2] === cChain[2]) {
      score += 3;
      reasons.push("catégorie voisine");
    } else if (tLeaf && cLeaf) {
      continue; // catégories sans rapport : un jean ne remplace pas un pull
    }

    const { rel, gap } = relation(target.categoryKey, target.size, c.categoryKey, c.size);
    if (rel === "meme") {
      score += 2;
      reasons.push("même taille");
    } else if (gap != null && gap <= 2) {
      score += gap === 1 ? 2 : 1;
      reasons.push(rel === "plus_grand" ? "taille au-dessus" : "taille en dessous");
    }

    if (target.brand && c.brand && target.brand.toLowerCase() === c.brand.toLowerCase()) {
      score += 2;
      reasons.push("même marque");
    }
    const tc = colorsOf(target.color);
    if (tc.length && colorsOf(c.color).some((x) => tc.includes(x))) {
      score += 1;
      reasons.push("même couleur");
    }
    if (c.online) score += 0.5;
    if (score < 4) continue;
    out.push({ ...c, score, sizeRelation: rel, reasons });
  }
  return out.sort((a, b) => b.score - a.score || (a.code < b.code ? -1 : 1)).slice(0, limit);
}

const eur = (cents: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(cents / 100)} €`;

/**
 * Message prêt à coller dans la conversation Vinted. Seuls les articles en
 * ligne y figurent : l'acheteur ne peut pas voir les autres.
 */
export function similarMessage(items: SimilarItem[]): string | null {
  const online = items.filter((i) => i.online);
  if (!online.length) return null;
  const lines = online.map((i) => {
    const parts = [i.title ?? i.code];
    if (i.size && !(i.title ?? "").includes(i.size.split(" ")[0])) parts.push(`taille ${i.size}`);
    if (i.priceCents != null) parts.push(eur(i.priceCents));
    return `- ${parts.join(" · ")}${i.url ? `\n  ${i.url}` : ""}`;
  });
  return `J’ai aussi ${online.length > 1 ? "ces articles" : "cet article"} en ce moment dans mon dressing, si ça peut vous aller :\n${lines.join("\n")}\nN’hésitez pas si vous voulez les mesures 🙂`;
}
