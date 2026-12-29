import { contredire, expertiser } from "@/lib/sourcing/agents";
import type { Dossier } from "@/lib/sourcing/equipe";
import { objetAEtudier, rangerDossier } from "@/lib/sourcing/store";
import { corps, handle, idDe } from "../_auth";

/**
 * L'étude d'un objet, en deux temps d'une à deux minutes : 1. le sourceur, l'analyste prix et le contrôleur ;
 * 2. le contre-expert, qui n'a pas vu leurs prix de vente. Le verdict est calculé ensuite (equipe.ts).
 */
export const maxDuration = 300;

export async function POST(request: Request) {
  return handle(async () => {
    const { id: brut, etape } = await corps(request);
    const id = idDe(brut);
    const x = id ? await objetAEtudier(id) : null;
    if (!id || !x) return { error: "Objet introuvable." };
    let dossier: Dossier;
    if (etape === 2) {
      if (!x.dossier) return { error: "Lancez d’abord l’étude de l’objet." };
      const { contre, iaCents } = await contredire(x.objet, x.dossier.expertise);
      dossier = { ...x.dossier, contre, iaCents: x.dossier.iaCents + iaCents };
    } else {
      const { expertise, controle, iaCents } = await expertiser(x.objet, x.criteres);
      dossier = { v: 2, at: new Date().toISOString(), coutCents: x.coutCents, expertise, contre: null, controle, iaCents };
    }
    await rangerDossier(id, dossier);
    return { iaCents: dossier.iaCents };
  });
}
