import { listPurchases, listSales } from "@/lib/data/books";
import { achatsCsv, recettesCsv } from "@/lib/domain/books";

/** Téléchargement du livre des recettes ou du registre des achats (CSV pour Excel). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const year = Number(url.searchParams.get("annee")) || new Date().getFullYear();
  const kind = url.searchParams.get("type") === "achats" ? "achats" : "recettes";
  const csv = kind === "achats" ? achatsCsv(await listPurchases(year)) : recettesCsv((await listSales(year))?.rows ?? []);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${kind === "achats" ? "registre-des-achats" : "livre-des-recettes"}-${year}.csv"`,
      "cache-control": "no-store",
    },
  });
}
