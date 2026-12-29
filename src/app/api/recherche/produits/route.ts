import { rangerTrouves, type Brut } from "@/lib/sourcing/store";
import { corps, handle } from "../_auth";

/** Objets trouvés sur Temu par l'extension : rangés tout de suite, triés juste après. */
export async function POST(request: Request) {
  return handle(async () => {
    const { products } = await corps(request);
    return rangerTrouves((Array.isArray(products) ? (products as Brut[]) : []).slice(0, 400));
  });
}
