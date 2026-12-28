import { DEFAULT_CONDITION } from "@/lib/domain/completion";
import { lesNumeros } from "@/lib/data/numeros";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/domain/books";
import { CONDITION_LABELS, STATUS_STYLES, type ItemCondition } from "@/lib/domain/status";

/**
 * Sauvegarde de toutes les fiches (sauf corbeille) en un fichier pour Excel.
 * Ce sont les fiches de Vendia ; rien n'est lu sur Vinted.
 */
export async function GET() {
  const supabase = await createClient();
  if (!supabase) return new Response("Base de données non branchée.", { status: 503 });
  const { data, error } = await supabase
    .from("items")
    .select(
      "id, code, status, title, description, size_label, color, material, condition, current_price_cents, purchase_price_cents, purchase_date, purchase_source, notes, created_at, brands(name), categories(name), sales(sold_at, sale_price_cents)",
    )
    .is("deleted_at", null)
    .order("item_number")
    .limit(10000);
  if (error) return new Response("Lecture impossible, réessayez.", { status: 500 });
  const { par } = await lesNumeros();
  const euros = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
  const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "");
  const rows = (data ?? []).map((i) => {
    const sale = Array.isArray(i.sales) ? i.sales[0] : i.sales;
    return [
      par.get(i.id) ?? "",
      STATUS_STYLES[i.status]?.label ?? i.status,
      i.title,
      i.brands?.name,
      i.categories?.name,
      i.size_label,
      i.color,
      i.material,
      CONDITION_LABELS[(i.condition ?? DEFAULT_CONDITION) as ItemCondition],
      euros(i.current_price_cents),
      euros(i.purchase_price_cents),
      i.purchase_date ? day(`${i.purchase_date}T12:00:00Z`) : "",
      i.purchase_source,
      day(i.created_at),
      day(sale?.sold_at),
      euros(sale?.sale_price_cents),
      i.description,
      i.notes,
      i.code,
    ];
  });
  const csv = toCsv([
    ["Numéro", "Étape", "Titre", "Marque", "Catégorie", "Taille", "Couleur", "Matière", "État", "Prix affiché (€)", "Prix d’achat (€)", "Acheté le", "Acheté où", "Créé le", "Vendu le", "Prix de vente (€)", "Description", "Notes", "Référence Vendia"],
    ...rows,
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="pli-sauvegarde-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
