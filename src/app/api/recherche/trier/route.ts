import { trier } from "@/lib/sourcing/agents";
import { objetsATrier, rangerTri } from "@/lib/sourcing/store";
import { corps, handle, idDe } from "../_auth";

/** Le trieur regarde la photo de chaque objet trouvé (20 à la fois). La page rappelle tant qu'il en reste. */
export const maxDuration = 120;
const PAR_PAQUET = 20;

export async function POST(request: Request) {
  return handle(async () => {
    const { ids } = await corps(request);
    const demandes = Array.isArray(ids) ? ids.flatMap((x) => idDe(x) ?? []) : null;
    if (demandes && !demandes.length) return { tries: 0, iaCents: 0 };
    const { lignes, objets, criteres } = await objetsATrier(demandes, PAR_PAQUET);
    if (!lignes.length) return { tries: 0, iaCents: 0 };
    const { tri, iaCents } = await trier(objets, criteres);
    await rangerTri(lignes, tri);
    return { tries: lignes.length, iaCents };
  });
}
