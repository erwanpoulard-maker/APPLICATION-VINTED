import { matchSize, resolveCategory } from "@/lib/catalog/vinted";
import { sizingForItem } from "./for-item";
import { formatJeanSize, jambeInterieure, type SizeGuide } from "./jeans";
import { estimateTopSize, topIndex, TOP_CHART } from "./tops";

/**
 * Taille déduite des mesures saisies par le vendeur, avec d'où elle vient et
 * à quel point elle est sûre. Marche des deux côtés (navigateur pour l'aperçu
 * en direct, serveur pour l'enregistrement). Les mesures sont toujours les
 * siennes, jamais devinées ; une taille déjà saisie (étiquette) l'emporte.
 */
export interface MeasuredSize {
  /** Taille à proposer pour la fiche (valeur Vinted), ou null si rien à proposer. */
  proposed: string | null;
  /** Ce que donnent les mesures, lisible (« W33/L34 - 42FR », « S/M »). */
  label: string;
  /** D'où vient la taille, en une phrase. */
  source: string;
  notes: string[];
  /** La taille déjà saisie ne colle pas aux mesures (elle est gardée). */
  conflict: string | null;
  kind: "jean" | "haut";
  /** Toutes les mesures utiles sont là et concordent : la taille peut se remplir seule. */
  precise: boolean;
  /** Mesures utiles qui manquent pour une taille sûre. */
  missing: string[];
  /** À remplir tout seul dans la case Taille : la case est vide, ou c'est un jean dont l'étiquette ne dit pas le L. */
  autoFill: boolean;
}

/** Montant moyen d'un jean (taille → entrejambe) : sert seulement à approcher le L sans entrejambe. */
const RISE_CM = 28;

export function measuredSize(
  guides: SizeGuide[] | null,
  item: { categoryKey: string | null | undefined; brand: string | null | undefined; sizeLabel: string | null | undefined },
  measures: Record<string, number | undefined>,
): MeasuredSize | null {
  const cat = resolveCategory(item.categoryKey);
  if (!cat) return null;
  const current = item.sizeLabel?.trim() || null;

  if (cat.sizes === "jeans") {
    if (!guides?.length) return null;
    const s = sizingForItem(guides, item, measures);
    const missing = [
      ...(measures.tour_taille ? [] : ["tour de taille (pour le W)"]),
      ...(measures.entrejambe ? [] : ["entrejambe (pour le L)"]),
    ];
    let w = s?.estimate.w ?? [];
    let l = s?.estimate.l ?? null;
    const notes = (s?.estimate.notes ?? []).filter((n) => !n.startsWith("Pas d’entrejambe saisi"));
    // Sans entrejambe, la longueur totale donne un L approché (montant moyen retiré).
    let approxL = false;
    if (l == null && !measures.entrejambe && measures.longueur && guides.length) {
      const guide = guides.find((g) => g.garment === "jean")?.data;
      const target = measures.longueur - RISE_CM;
      const near = guide ? [...guide.inseam].sort((a, b) => Math.abs(a.cm - target) - Math.abs(b.cm - target))[0] : null;
      if (near && Math.abs(near.cm - target) <= 4) {
        l = near.l;
        approxL = true;
        notes.push(`L approché d’après la longueur totale (${fmt(measures.longueur)} cm moins un montant moyen de ${RISE_CM} cm) : mesure l’entrejambe pour être sûr.`);
      }
    }
    if (!s && !approxL) return null;
    w = w ?? [];
    const fr = s?.estimate.fr ?? null;
    const label = formatJeanSize(w, l, fr);
    const precise = w.length === 1 && !!measures.entrejambe && l != null && !s?.conflict;
    // Taille déjà saisie : on garde son W (étiquette) ; les mesures ne font qu'ajouter L et FR, si elles sont sûres.
    const proposed = current ? (precise ? (s?.proposed ?? null) : null) : s?.estimate.proche ? formatJeanSize([s.estimate.proche.w], s.estimate.l, s.estimate.proche.fr) : null;
    return {
      proposed,
      label,
      source: s?.otherBrandGuide
        ? `Barème ${s.otherBrandGuide} (pas encore de barème pour ${item.brand?.trim() || "cette marque"}) : W et L sont des pouces, communs à toutes les marques ; le FR est indicatif.`
        : `Barème ${item.brand?.trim() || "jeans"} : ceinture à plat pour le W, ${jambeInterieure(measures).fourche ? "longueur moins fourche" : "entrejambe"} pour le L.`,
      notes: [...notes, ...(s?.estimate.model ? [s.estimate.model.text] : [])],
      conflict: s?.conflict ?? null,
      kind: "jean",
      precise,
      missing,
      // Case vide : la taille la plus proche se met seule. Une taille d'étiquette garde son W et reçoit seulement L et FR sûrs.
      autoFill: !!proposed && (precise || !current),
    };
  }

  const audience = cat.sizes === "homme_lettres" ? "homme" : cat.sizes === "femme_lettres" ? "femme" : null;
  if (!audience || !cat.measures.includes("aisselle_aisselle")) return null;
  const top = estimateTopSize(audience, measures.aisselle_aisselle);
  if (!top) return null;
  const notes = [...top.notes];
  const missing: string[] = [];
  // Recoupement : épaules (et longueur chez l'homme) confirment ou non la taille donnée par la largeur.
  const checks: { label: string; key: "epaules" | "longueur" }[] = [{ label: "épaules", key: "epaules" }];
  if (audience === "homme") checks.push({ label: "longueur", key: "longueur" });
  let agree = 0;
  const mainIndex = TOP_CHART[audience].findIndex((r) => r.size === top.size);
  for (const c of checks) {
    if (!cat.measures.includes(c.key)) continue;
    const v = measures[c.key];
    if (!v) {
      missing.push(c.label);
      continue;
    }
    const i = topIndex(audience, c.key, v);
    if (i == null) continue;
    if (i === mainIndex) agree++;
    else notes.push(`Les ${c.label} (${fmt(v)} cm) font plutôt penser à ${TOP_CHART[audience][i]?.size ?? "une autre taille"} : coupe ${i > mainIndex ? "large aux épaules ou longue" : "ajustée ou courte"} ?`);
  }
  const value = top.size ? (matchSize(cat.key, top.size) ?? top.size) : null;
  const sameAsCurrent = !!current && !!value && (current === value || matchSize(cat.key, current) === value);
  const checked = checks.filter((c) => cat.measures.includes(c.key)).length;
  const precise = !!value && !top.label.includes("/") && checked > 0 && agree === checked;
  return {
    proposed: value && !current ? value : null,
    label: top.label,
    source: `Repère moyen ${audience} d’après la largeur aisselle à aisselle${checked ? `, recoupée par ${checks.map((c) => c.label).join(" et ")}` : ""} (coupe normale). Ce n’est pas le barème de la marque : l’étiquette fait foi.`,
    notes,
    conflict: current && value && !sameAsCurrent ? `Ta taille « ${current} » est gardée ; les mesures donnent plutôt ${top.label}.` : null,
    kind: "haut",
    precise,
    missing,
    autoFill: !current && !!value,
  };
}

/** La taille écrite à la main ou lue sur l'étiquette ; null si elle venait déjà de ces mesures : elle les suit alors. */
export function tailleEcrite(guides: SizeGuide[] | null, item: Parameters<typeof measuredSize>[1], mesures: Record<string, number | undefined>): string | null {
  const taille = item.sizeLabel?.trim() || null;
  const r = taille ? measuredSize(guides, { ...item, sizeLabel: null }, mesures) : null;
  return r?.autoFill && r.proposed === taille ? null : taille;
}

function fmt(n: number) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
}
