import { readScreenshots } from "@/lib/sourcing/agents";
import { insertRawProducts } from "@/lib/sourcing/store";
import { handle } from "../_auth";

/** Agent « lecteur de captures » : produits Temu lus sur des captures d'écran (6 au plus par envoi). */
export const maxDuration = 120;

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await request.json().catch(() => null)) as { images?: { mediaType?: unknown; base64?: unknown }[] } | null;
    const images = (Array.isArray(body?.images) ? body.images : [])
      .filter((i) => typeof i?.base64 === "string" && i.base64.length < 6_000_000 && TYPES.has(String(i.mediaType)))
      .slice(0, 6)
      .map((i) => ({ mediaType: i.mediaType as "image/jpeg" | "image/png" | "image/webp", base64: i.base64 as string }));
    if (!images.length) return { added: 0, skipped: 0 };
    const products = await readScreenshots(images);
    return insertRawProducts(products.map((p) => ({ title: p.title, price: p.price_eur, sales: p.sales })), "capture");
  });
}
