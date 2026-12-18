import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

/**
 * Les agents de la recherche de produits. Chacun fait un seul travail :
 *   1. « Chasseur de tendances » : cherche sur le web ce qui se vend en ce moment
 *      (Temu, TikTok, Vinted) et rédige une note de recherche ;
 *   2. « Estimateur Vinted » : pour des produits Temu donnés, estime le prix de
 *      revente d'occasion sur Vinted, la demande et les risques ;
 *   3. « Lecteur de captures » : lit des captures d'écran de l'appli Temu ;
 *   4. « Metteur en fiche » : transforme une note de recherche en liste propre.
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
- Risque "attention" pour : électronique sans marque (pannes, retours), produits très bon marché que tout le monde a déjà, articles fragiles ou lourds à envoyer.
- Prix de revente : celui d'un article d'occasion en très bon état sur Vinted France, réaliste (ce qui part vraiment), pas le prix neuf.
- Les produits Temu se revendent bien quand : ils sont introuvables en boutique en France, utiles, jolis en photo, légers à expédier, et que l'acheteur Vinted ne sait pas qu'ils coûtent 3 € sur Temu.`;

/** Recherche web, puis note en texte. Les pauses de l'outil sont reprises jusqu'à 3 fois. */
async function research(system: string, prompt: string, maxSearches: number): Promise<string> {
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
${opts.avoid.length ? `Déjà dans la liste, à NE PAS reproposer : ${opts.avoid.slice(0, 80).join(" ; ")}.\n` : ""}Pour chaque produit, donne : nom, rayon, mots de recherche, prix Temu typique, fourchette et prix probable de revente d'occasion sur Vinted, demande (1-5), délai de vente, risque (ok / attention / interdit) et pourquoi. Classe du plus rentable au moins rentable. Écris en français.`,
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
export async function estimateResale(products: { title: string; priceEur: number | null; sales?: string | null }[]): Promise<ResaleEstimate[]> {
  const list = products.map((p, i) => `${i}. ${p.title}${p.priceEur != null ? ` — ${p.priceEur.toFixed(2)} € sur Temu` : ""}${p.sales ? ` — ${p.sales}` : ""}`).join("\n");
  const brief = await research(
    `Tu es un expert des prix de l'occasion sur Vinted France. Tu vérifies sur le web quand tu as un doute.\n${COMMON_RULES}`,
    `Voici des produits trouvés sur Temu. Pour CHACUN (garde son numéro) : un nom court en français, son rayon, 2 à 5 mots de recherche pour Vinted, la fourchette et le prix probable de revente d'occasion sur Vinted France, la demande (1-5), le délai de vente, le risque (ok / attention / interdit) et pourquoi, en une phrase.\n\n${list}`,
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
