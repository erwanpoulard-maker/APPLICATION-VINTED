import { chasser } from "@/lib/sourcing/agents";
import { achatMaxi } from "@/lib/sourcing/equipe";
import { lireParametres, NOT_READY, rangerReglages, sourcingContext } from "@/lib/sourcing/store";
import { corps, handle } from "../_auth";

/** Le chasseur : quels objets de ce type se revendent, avec leurs preuves. Une à trois minutes. */
export const maxDuration = 300;

export async function POST(request: Request) {
  return handle(async () => {
    const { mots: brut } = await corps(request);
    const mots = typeof brut === "string" ? brut.replace(/\s+/g, " ").trim().slice(0, 120) : "";
    if (mots.length < 2) return { error: "Écrivez ce que vous cherchez." };
    const c = await sourcingContext();
    if (!c) return { error: NOT_READY };
    const p = await lireParametres(c);
    const r = await chasser(mots, p.reglages.criteres);
    // Gardées pour donner un repère de prix aux objets trouvés ensuite. Sans la mise à jour de la base, la recherche marche quand même.
    if (r.pistes.length) await rangerReglages(c, { derniere: { mots, at: new Date().toISOString(), pistes: r.pistes } });
    const calcul = { offrePct: p.reglages.offrePct, emballageCents: p.marge.costPerSaleCents, beneficeMiniCents: p.marge.minProfitCents };
    return { ...r, pistes: r.pistes.map((x) => ({ ...x, achatMaxiCents: achatMaxi(x.juste_eur, p.reglages.portCents + p.reglages.importCents, calcul) })) };
  });
}
