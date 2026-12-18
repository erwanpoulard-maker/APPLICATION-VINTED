import { huntTrends } from "@/lib/sourcing/agents";
import { insertIdeas, sourcingContext } from "@/lib/sourcing/store";
import { handle } from "../_auth";

/** Agent « chasseur de tendances » : recherche web puis liste chiffrée. Peut prendre 1 à 3 minutes. */
export const maxDuration = 300;

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await request.json().catch(() => null)) as { theme?: unknown; budget?: unknown; count?: unknown } | null;
    const theme = typeof body?.theme === "string" ? body.theme.trim().slice(0, 120) : "";
    const budget = Number(body?.budget);
    const count = Math.min(30, Math.max(5, Math.round(Number(body?.count) || 20)));
    const c = await sourcingContext();
    const { data } = c ? await c.supabase.from("sourcing_products").select("title").order("created_at", { ascending: false }).limit(150) : { data: null };
    const ideas = await huntTrends({
      theme: theme || undefined,
      maxBudgetEur: Number.isFinite(budget) && budget > 0 ? budget : undefined,
      count,
      avoid: (data ?? []).map((d) => d.title),
    });
    return { added: await insertIdeas(ideas) };
  });
}
