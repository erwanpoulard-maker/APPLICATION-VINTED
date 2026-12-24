import { Card, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatCents } from "@/lib/money";
import { plural } from "@/lib/text/plural";

/**
 * L'argent de TOUTES les boutiques : chaque vente, sur n'importe quel compte Vinted,
 * compte dans votre bénéfice. Total d'abord, puis le détail par boutique.
 * Rien n'est affiché avec une seule boutique (les chiffres de la page suffisent).
 */
export async function AllShopsMoney({ from, to, period }: { from?: string; to?: string; period: string }) {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("money_by_shop", { p_from: from ?? null, p_to: to ?? null });
  if (error || !data || data.length < 2) return null;
  const sum = (k: "ventes" | "encaisse" | "benefice" | "sans_prix_achat" | "stock_cout") => data.reduce((s, r) => s + Number(r[k] ?? 0), 0);
  const missing = sum("sans_prix_achat");
  return (
    <Card className="border-pin">
      <CardTitle aside={period}>Toutes vos boutiques ensemble</CardTitle>
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span>
            <span className="text-subtle">Bénéfice </span>
            <b className="text-[22px] tabular-nums">{formatCents(sum("benefice"), { round: true })}</b>
          </span>
          <span>
            <span className="text-subtle">Encaissé </span>
            <b className="tabular-nums">{formatCents(sum("encaisse"), { round: true })}</b>
            <span className="text-subtle"> · {plural(sum("ventes"), "vente(s)")}</span>
          </span>
          <span>
            <span className="text-subtle">Argent dans le stock </span>
            <b className="tabular-nums">{formatCents(sum("stock_cout"), { round: true })}</b>
          </span>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-subtle">
              <th className="py-1 font-normal">Boutique</th>
              <th className="py-1 text-right font-normal">Ventes</th>
              <th className="py-1 text-right font-normal">Encaissé</th>
              <th className="py-1 text-right font-normal">Bénéfice</th>
              <th className="py-1 text-right font-normal max-sm:hidden">Stock</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="py-1.5">
                  {r.name}
                  {r.active ? <span className="text-subtle"> (ouverte)</span> : null}
                </td>
                <td className="py-1.5 text-right tabular-nums">{r.ventes}</td>
                <td className="py-1.5 text-right tabular-nums">{formatCents(Number(r.encaisse), { round: true })}</td>
                <td className="py-1.5 text-right tabular-nums">{formatCents(Number(r.benefice), { round: true })}</td>
                <td className="py-1.5 text-right tabular-nums max-sm:hidden">{formatCents(Number(r.stock_cout), { round: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 text-xs text-subtle">
          Les chiffres plus bas sur cette page ne concernent que la boutique ouverte.
          {missing ? ` ${plural(missing, "vente(s)")} sans prix d’achat ${missing > 1 ? "ne comptent" : "ne compte"} pas dans le bénéfice.` : ""}
        </p>
      </div>
    </Card>
  );
}
