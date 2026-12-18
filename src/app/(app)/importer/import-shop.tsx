import { listShops } from "@/lib/data/shops";
import { switchShop } from "@/app/(app)/boutiques/actions";

/** Avant de glisser les photos : dans quelle boutique iront les articles, et un clic pour en changer. */
export async function ImportShop() {
  const { shops } = await listShops();
  if (shops.length < 2) return null;
  const current = shops.find((s) => s.active) ?? shops[0];
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-pin bg-surface px-4 py-3 text-sm">
      <span>
        📥 Les articles de cette séance iront dans la boutique de <b>{current.name}</b> (n° {current.prefix}-…).
      </span>
      <span className="text-subtle">Les photos sont à quelqu’un d’autre ?</span>
      {shops
        .filter((s) => !s.active)
        .map((s) => (
          <form key={s.id} action={switchShop}>
            <input type="hidden" name="shop" value={s.id} />
            <input type="hidden" name="back" value="/importer" />
            <button type="submit" className="cursor-pointer rounded-full border border-line-strong bg-surface px-3 py-1 text-[13px] font-[600] text-ink hover:bg-sunken">
              Importer pour {s.name}
            </button>
          </form>
        ))}
      <span className="w-full text-xs text-subtle">
        Séance mélangée ? Importez tout ici, puis sur chaque fiche « pas la bonne boutique ? » envoie l’article chez la bonne personne en un clic.
      </span>
    </div>
  );
}
