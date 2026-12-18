import { insertRawProducts, type RawProduct } from "@/lib/sourcing/store";
import { handle } from "../_auth";

/** Produits venus de l'extension (page Temu) ou tapés à la main. L'analyse se lance ensuite. */
export async function POST(request: Request) {
  return handle(async () => {
    const body = (await request.json().catch(() => null)) as { products?: RawProduct[]; source?: unknown } | null;
    const products = (Array.isArray(body?.products) ? body.products : []).slice(0, 400);
    return insertRawProducts(products, body?.source === "temu" ? "temu" : "saisie");
  });
}
