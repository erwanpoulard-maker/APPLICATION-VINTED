import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { GARMENT_FIELDS, VIEW } from "@/lib/vision/schema";

/**
 * Les agents de la recherche de produits. Chacun fait un seul travail :
 *   1. « Chasseur de tendances » : cherche sur le web ce qui se vend en ce moment
 *      (Temu, TikTok, Vinted) et rédige une note de recherche ;
 *   2. « Estimateur Vinted » : pour des produits Temu donnés, estime le prix de
 *      revente d'occasion sur Vinted, la demande et les risques ;
 *   3. « Lecteur de captures » : lit des captures d'écran de l'appli Temu ;
 *   4. « Lecteur de fiche » : lit les captures d'UN produit (matière, dimensions…) ;
 *   5. « Rédacteur » : écrit l'annonce d'après les vraies photos de l'article ;
 *   6. « Metteur en fiche » : transforme une note de recherche en liste propre.
 * Le calcul du bénéfice, lui, ne passe pas par l'IA (src/lib/sourcing/margin.ts).
 */

const RESEARCH_MODEL = process.env.SOURCING_RESEARCH_MODEL || "claude-opus-5-5";
const FAST_MODEL = process.env.SOURCING_FAST_MODEL || "claude-haiku-5-5";

export class SourcingError extends Error {}

function client() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new SourcingError("L’IA n’est pas activée (clé ANTHROPIC_API_KEY manquante dans Vercel).");
  return new Anthropic({ apiKey });
}

function friendly(error: unknown): never {
  if (error instanceof SourcingError) throw error;
  if (error instanceof Anthropic.AuthenticationError) throw new SourcingError("La clé de l’IA est refusée : vérifiez-la dans Vercel.");
  if (error instanceof Anthropic.RateLimitError) throw new SourcingError("L’IA est saturée pour l’instant, réessayez dans une minute.");
  if (error instanceof Anthropic.APIError) throw new SourcingError(`L’IA a répondu une erreur (${error.status ?? "?"}), réessayez.`);
  console.error("recherche produits:", error);
  throw new SourcingError("La recherche n’a pas abouti, réessayez.");
}

const COMMON_RULES = `Contexte : une personne en France achète des produits sur Temu, s'en sert elle-même, puis les revend D'OCCASION sur Vinted (particulier, pas de frais vendeur ; l'acheteur paie protection et port).
Règles :
- Jamais de produit de marque ou d'imitation de marque (Nike, Stanley, Labubu, Apple, Disney…) : sur Temu ce sont des contrefaçons, interdites sur Vinted. Si un produit en est, risque = "interdit".
- Risque "interdit" aussi pour ce que Vinted refuse d'occasion : cosmétiques ou produits d'hygiène entamés, sous-vêtements portés, alimentaire, médicaments, armes, articles pour adulte.
- Risque "attention" pour : électronique sans marque (pannes, normes CE douteuses), produits très bon marché que tout le monde a déjà, articles fragiles ou lourds à envoyer.
- Prix de revente : celui d'un article d'occasion en très bon état sur Vinted France, réaliste (ce qui part vraiment, après offre), pas le prix neuf. Un acheteur Vinted qui reconnaît un produit Temu ne paiera pas plus que son prix Temu : en tenir compte.
Ce qui fait un bon achat-revente (critères des outils de recherche produits, adaptés à l'occasion) :
- introuvable en boutique en France et pas en première page d'Amazon ; effet « waouh » ou problème résolu, visible en une photo ;
- demande stable ou montante (pas un pic déjà retombé), et la bonne saison pour vendre ;
- petit et léger (petit colis Vinted), solide à l'envoi ;
- tient à l'usage : après avoir servi, il doit rester en très bon état, sinon il ne se revend pas ;
- prix de revente idéal entre 15 et 30 € : c'est là que Vinted vend le plus vite ;
- peu de concurrence en neuf sur Vinted pour le même produit.
Qualité (note sur 10 et niveau) : juge les matières et les finitions comme un acheteur averti. Situe le niveau par rapport aux enseignes connues (Shein/Primark = entrée, H&M/Zara/Mango = milieu, Uniqlo/COS/Massimo Dutti = bon, matières des marques premium ou de luxe = premium) en disant ce qui manque ou ce qui est au niveau (ex. « polyester fin là où Zara mettrait de la viscose ; une pièce de luxe serait en laine »). Les marques ne servent QU'À situer la qualité, jamais dans une annonce.`;

/** Recherche web, puis note en texte. Les pauses de l'outil sont reprises jusqu'à 3 fois. */
async function research(system: string, prompt: string | Anthropic.Beta.BetaContentBlockParam[], maxSearches: number): Promise<string> {
  const anthropic = client();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt }];
  let text = "";
  try {
    for (let round = 0; round < 4; round++) {
      const response = await anthropic.beta.messages.create({
        model: RESEARCH_MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system,
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: maxSearches, user_location: { type: "approximate", country: "FR", timezone: "Europe/Paris" } }],
        messages,
      });
      if (response.stop_reason === "refusal") throw new SourcingError("L’IA a refusé cette recherche. Essayez avec d’autres mots.");
      for (const block of response.content) if (block.type === "text") text += block.text;
      if (response.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: response.content });
    }
  } catch (error) {
    friendly(error);
  }
  if (!text.trim()) throw new SourcingError("La recherche n’a rien rapporté, réessayez.");
  return text;
}

/** Met une note libre en fiche structurée (modèle rapide, réponse garantie au bon format). */
async function structure<T extends z.ZodType>(schema: T, instruction: string, content: Anthropic.ContentBlockParam[]): Promise<z.infer<T>> {
  try {
    const response = await client().messages.parse({
      model: FAST_MODEL,
      max_tokens: 16000,
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      system: instruction,
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal") throw new SourcingError("L’IA a refusé ce contenu.");
    if (!response.parsed_output) throw new SourcingError("La réponse de l’IA était illisible, réessayez.");
    return response.parsed_output;
  } catch (error) {
    friendly(error);
  }
}

const Risk = z.enum(["ok", "attention", "interdit"]);

const Tier = z.enum(["tres_bas", "entree", "milieu", "bon", "premium"]);
const Shipping = z.enum(["petit", "moyen", "grand"]);

const IdeaSchema = z.object({
  title: z.string().describe("Nom court et clair du produit, en français"),
  category: z.string().describe("Rayon : maison, déco, cuisine, rangement, sport, beauté (outil), accessoires, enfant, animaux, high-tech, mode…"),
  search_query: z.string().describe("2 à 5 mots à taper sur Temu ET sur Vinted pour trouver ce produit"),
  temu_price_eur: z.number().nullable().describe("Prix Temu typique en euros, null si inconnu"),
  resale_low_eur: z.number().nullable(),
  resale_high_eur: z.number().nullable(),
  resale_eur: z.number().nullable().describe("Prix de revente d'occasion le plus probable sur Vinted"),
  demand: z.number().describe("1 = presque personne ne cherche, 5 = s'arrache"),
  sell_speed: z.string().describe("Délai de vente probable, ex. « quelques jours », « 1 à 3 semaines »"),
  risk_level: Risk,
  risk_note: z.string().nullable(),
  reasoning: z.string().describe("Pourquoi ça se revend (ou pas), en 1 à 2 phrases simples"),
  materials: z.string().nullable().describe("Matières probables, ex. « 95 % polyester, 5 % élasthanne », « ABS + LED »"),
  quality_score: z.number().describe("Qualité 1 à 10 (matières, finitions, tenue à l'usage)"),
  quality_tier: Tier,
  quality_note: z.string().describe("Une phrase qui compare la qualité aux enseignes connues et au haut de gamme"),
  durability: z.string().describe("Comment il vieillit à l'usage, et s'il reste revendable après"),
  season: z.string().nullable().describe("Meilleure période pour le revendre, ex. « septembre à décembre », null si toute l'année"),
  shipping_size: Shipping.describe("Format de colis Vinted : petit (< 1 kg, boîte à chaussures), moyen, grand"),
});
export type SourcingIdea = z.infer<typeof IdeaSchema>;

const IdeasSchema = z.object({ ideas: z.array(IdeaSchema) });

/** Agent 1 : les produits Temu qui marchent en ce moment, avec leur potentiel sur Vinted. */
export async function huntTrends(opts: { theme?: string; maxBudgetEur?: number; count: number; avoid: string[] }): Promise<SourcingIdea[]> {
  const today = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", month: "long", year: "numeric" });
  const brief = await research(
    `Tu es un acheteur-revendeur expérimenté sur Vinted France. Tu cherches sur le web, tu recoupes, tu ne devines pas.\n${COMMON_RULES}`,
    `Nous sommes en ${today}. Trouve ${opts.count} produits vendus sur Temu qui ont le meilleur potentiel d'achat-revente sur Vinted France en ce moment${opts.theme ? `, dans le thème : « ${opts.theme} »` : ", tous rayons confondus"}${opts.maxBudgetEur ? `, à moins de ${opts.maxBudgetEur} € pièce sur Temu` : ""}.
Cherche : les meilleures ventes et tendances Temu, les produits viraux TikTok/Instagram en France, ce qui se vend vite sur Vinted (et à quel prix d'occasion), la saison qui arrive.
${opts.avoid.length ? `Déjà dans la liste, à NE PAS reproposer : ${opts.avoid.slice(0, 80).join(" ; ")}.\n` : ""}Pour chaque produit, donne : nom, rayon, mots de recherche, prix Temu typique, fourchette et prix probable de revente d'occasion sur Vinted, demande (1-5), délai de vente, risque (ok / attention / interdit) et pourquoi, matières probables, qualité sur 10 avec son niveau comparé aux enseignes, tenue à l'usage, meilleure saison pour vendre, taille du colis. Écarte d'office les produits de mauvaise qualité qui ne survivront pas à l'usage. Classe du plus rentable au moins rentable. Écris en français.`,
    10,
  );
  const out = await structure(IdeasSchema, "Recopie fidèlement chaque produit de la note de recherche dans le format demandé. N'invente rien : laisse null ce que la note ne donne pas. Montants en euros.", [
    { type: "text", text: brief },
  ]);
  return out.ideas.slice(0, opts.count);
}

const EstimateSchema = z.object({
  products: z.array(
    IdeaSchema.omit({ temu_price_eur: true }).extend({ index: z.number().int().describe("Numéro du produit dans la liste fournie") }),
  ),
});
export type ResaleEstimate = z.infer<typeof EstimateSchema>["products"][number];

/** Agent 2 : pour des produits Temu précis, ce qu'ils valent d'occasion sur Vinted. */
export interface ProductToEstimate {
  title: string;
  priceEur: number | null;
  sales?: string | null;
  rating?: number | null;
  reviews?: number | null;
  specs?: string | null;
}

export async function estimateResale(products: ProductToEstimate[]): Promise<ResaleEstimate[]> {
  const list = products
    .map(
      (p, i) =>
        `${i}. ${p.title}${p.priceEur != null ? ` — ${p.priceEur.toFixed(2)} € sur Temu` : ""}${p.sales ? ` — ${p.sales}` : ""}${p.rating ? ` — note ${p.rating}/5${p.reviews ? ` (${p.reviews} avis)` : ""}` : ""}${p.specs ? `\n   Fiche Temu : ${p.specs.slice(0, 600)}` : ""}`,
    )
    .join("\n");
  const brief = await research(
    `Tu es un expert des prix de l'occasion sur Vinted France. Tu vérifies sur le web quand tu as un doute.\n${COMMON_RULES}`,
    `Voici des produits trouvés sur Temu. Pour CHACUN (garde son numéro) : un nom court en français, son rayon, 2 à 5 mots de recherche pour Vinted, la fourchette et le prix probable de revente d'occasion sur Vinted France, la demande (1-5), le délai de vente, le risque (ok / attention / interdit) et pourquoi en une phrase, les matières (celles de la fiche Temu si elle est donnée), la qualité sur 10 avec son niveau et la comparaison aux enseignes, la tenue à l'usage, la meilleure saison pour vendre et la taille du colis. Vérifie sur le web les prix d'occasion des produits qui te semblent les plus prometteurs.\n\n${list}`,
    Math.min(8, 2 + Math.ceil(products.length / 4)),
  );
  const out = await structure(EstimateSchema, "Recopie fidèlement chaque produit de la note dans le format demandé, avec son numéro d'origine. N'invente rien. Montants en euros.", [
    { type: "text", text: brief },
  ]);
  return out.products.filter((p) => p.index >= 0 && p.index < products.length);
}

const ScreenshotSchema = z.object({
  products: z.array(
    z.object({
      title: z.string().describe("Nom du produit tel qu'affiché, raccourci et en français"),
      price_eur: z.number().nullable().describe("Prix affiché en euros (le prix payé, pas le prix barré)"),
      sales: z.string().nullable().describe("Ventes affichées, ex. « 10K+ vendus »"),
    }),
  ),
});

/** Agent 3 : lit les produits visibles sur des captures d'écran de Temu. */
export async function readScreenshots(images: { mediaType: "image/jpeg" | "image/png" | "image/webp"; base64: string }[]) {
  const content: Anthropic.ContentBlockParam[] = images.map((img) => ({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } }));
  content.push({ type: "text", text: "Liste chaque produit visible sur ces captures de l'appli ou du site Temu, une seule fois même s'il apparaît sur deux captures." });
  const out = await structure(ScreenshotSchema, "Tu lis des captures d'écran de Temu et tu recopies les produits avec leur prix. Ignore les bannières, les codes promo et les produits coupés dont on ne lit pas le nom.", content);
  return out.products;
}

const DeepSchema = z.object({
  verdict: z.string().describe("2 à 3 phrases : faut-il l'acheter pour le revendre, et pourquoi"),
  quality: z.object({
    score: z.number().describe("1 à 10"),
    tier: Tier,
    materials: z.string().nullable(),
    finishing: z.string().describe("Finitions : coutures, épaisseur, fermetures, impressions, ce qui trahit le bas de gamme"),
    vs_mid_market: z.string().describe("Comparaison avec une pièce équivalente chez Zara / H&M / Mango (ou l'équivalent du rayon pour un objet)"),
    vs_premium: z.string().describe("Comparaison avec le haut de gamme ou le luxe : quelle matière et quelle finition on y trouverait, et l'écart"),
    durability: z.string().describe("Comment il vieillit à l'usage, et dans quel état il sera au moment de le revendre"),
    care_tips: z.string().describe("Comment s'en servir et l'entretenir pour le revendre en très bon état"),
  }),
  market: z.object({
    resale_low_eur: z.number().nullable(),
    resale_eur: z.number().nullable(),
    resale_high_eur: z.number().nullable(),
    demand: z.number().describe("1 à 5"),
    competition: z.string().describe("Combien d'annonces semblables sur Vinted, part de neuf, prix pratiqués"),
    season: z.string().nullable(),
    buyer_profile: z.string().describe("Qui l'achète d'occasion et ce qu'il cherche"),
  }),
  listing: z.object({
    vinted_title: z.string().describe("Titre d'annonce Vinted, sans aucune marque, 60 caractères au plus"),
    selling_points: z.array(z.string()).describe("3 arguments de vente honnêtes"),
    photo_tips: z.array(z.string()).describe("2 à 3 conseils de photo"),
  }),
  buy_advice: z.string().describe("Quoi choisir sur Temu (variante, couleur, taille), quoi vérifier dans les avis avec photos"),
  red_flags: z.array(z.string()).describe("Ce qui peut faire rater la revente"),
  shipping_size: Shipping,
});
export type DeepAnalysis = z.infer<typeof DeepSchema>;

/** Agent 5 : analyse approfondie d'un produit (qualité, marché, annonce), avec recherche web et photo. */
export async function deepAnalysis(p: {
  title: string;
  priceEur: number | null;
  temuUrl: string | null;
  imageUrl: string | null;
  specs: string | null;
  materialsSummary: string | null;
  vinted: string | null;
}): Promise<DeepAnalysis> {
  const text = `Analyse à fond ce produit Temu pour un achat, un usage personnel, puis une revente d'occasion sur Vinted France.
Produit : ${p.title}${p.priceEur != null ? ` — ${p.priceEur.toFixed(2)} € sur Temu` : ""}${p.temuUrl ? `\nLien : ${p.temuUrl}` : ""}
${p.specs ? `Fiche Temu : ${p.specs.slice(0, 1500)}\n` : ""}${p.materialsSummary ? `Lecture des matières (calcul Vendia) : ${p.materialsSummary}\n` : ""}${p.vinted ? `Relevé fait sur Vinted : ${p.vinted}\n` : ""}
Cherche sur le web : avis d'acheteurs (qualité réelle à réception, matière vraie ou annoncée), prix d'occasion de produits semblables sur Vinted et Leboncoin, tendance. Juge la qualité matière par matière et compare-la à Zara / H&M (ou l'équivalent du rayon) puis au haut de gamme et au luxe. Si une photo est jointe, regarde les finitions. Écris en français simple.`;
  const system = `Tu es un acheteur-revendeur expert de Vinted France et un spécialiste des matières (textile, cuir, bois, métaux, plastiques). Tu es franc : si c'est de la mauvaise qualité, tu le dis.\n${COMMON_RULES}`;
  const withImage: Anthropic.Beta.BetaContentBlockParam[] = p.imageUrl ? [{ type: "image", source: { type: "url", url: p.imageUrl } }, { type: "text", text }] : [{ type: "text", text }];
  let brief: string;
  try {
    brief = await research(system, withImage, 6);
  } catch (error) {
    // Photo refusée (site qui bloque, format) : on refait sans elle.
    if (!p.imageUrl || !(error instanceof SourcingError) || !error.message.includes("(400)")) throw error;
    brief = await research(system, text, 6);
  }
  return structure(DeepSchema, "Recopie fidèlement l'analyse dans le format demandé. N'invente rien ; laisse null ce que l'analyse ne donne pas. Montants en euros.", [{ type: "text", text: brief }]);
}

const FactsSchema = z.object({
  material: z.string().nullable().describe("Composition ou matière écrite sur la page, ex. « 95 % polyester, 5 % élasthanne »"),
  dimensions: z.string().nullable().describe("Dimensions ou mesures écrites, avec l'unité"),
  sizes: z.string().nullable().describe("Tailles proposées"),
  color: z.string().nullable().describe("Couleur ou variante choisie à l'écran"),
  features: z.array(z.string()).describe("Caractéristiques écrites et utiles, 5 au plus"),
});

/** Agent 4 : ce que Temu annonce sur UN produit. Sert de point de contrôle, jamais de description. */
export async function readProductFacts(urls: string[]): Promise<z.infer<typeof FactsSchema>> {
  const content: Anthropic.ContentBlockParam[] = urls.map((url) => ({ type: "image", source: { type: "url", url } }));
  content.push({ type: "text", text: "Ces captures montrent toutes le même produit Temu. Recopie en français ce qui est ÉCRIT dessus." });
  return structure(FactsSchema, "Tu recopies les informations écrites sur des captures d'écran d'une page produit. N'invente rien et ne devine rien d'après l'image : null si ce n'est pas écrit. Ignore les promotions.", content);
}

const ListingSchema = z.object({
  photos: z.array(
    z.object({
      index: z.number().int(),
      view: VIEW,
      own_photo: z.boolean().describe("false seulement si c'est clairement une capture d'écran, une image de boutique ou de catalogue, un montage ou une image de synthèse"),
    }),
  ),
  main_index: z.number().int().describe("Numéro de la photo la plus claire où l'on voit l'article en entier"),
  type: z.string(),
  audience: z.enum(["femme", "homme", "enfant", "mixte"]).nullable(),
  color: z.string().nullable(),
  brand: z.string().nullable(),
  size: z.string().nullable(),
  material: z.string().nullable(),
  defects: z.array(z.string()),
  title: z.string(),
  details: z.string().nullable(),
});
export type ListingDraft = z.infer<typeof ListingSchema>;

/** Agent 5 : écrit l'annonce en ne regardant QUE les photos que la personne a prises de son article. */
export async function writeListing(urls: string[]): Promise<ListingDraft> {
  const content: Anthropic.ContentBlockParam[] = urls.flatMap((url, i): Anthropic.ContentBlockParam[] => [
    { type: "text", text: `Photo ${i}` },
    { type: "image", source: { type: "url", url } },
  ]);
  content.push({ type: "text", text: "Prépare l'annonce de cet article." });
  return structure(
    ListingSchema,
    `Tu aides une personne qui revend sur Vinted des articles qu'elle a utilisés. Tu reçois les photos d'UN article (vêtement, accessoire ou objet). L'annonce doit montrer l'article tel qu'il est : ne décris que ce qui se voit, et signale chaque trace d'usage visible.
Pour chaque photo : son numéro, sa vue, et own_photo. Une vraie photo sur cintre, au sol ou portée, même très propre, est une photo de la personne. Dans le doute, own_photo = true.
Si l'article n'est pas un vêtement, adapte les mêmes champs (type : « lampe de chevet », « organisateur de sac »…).
Remplis en français :
${GARMENT_FIELDS}`,
    content,
  );
}
