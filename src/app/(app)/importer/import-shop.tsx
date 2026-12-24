import { listShops } from "@/lib/data/shops";
import { switchShop } from "@/app/(app)/boutiques/actions";

/** Avant de glisser les photos : dans quelle boutique iront les articles, et un clic pour en changer. */
export async function ImportShop() {
  const { shops } = await listShops();
  if (shops.length < 2) return null;
  const current = shops.find((s) => s.active) ?? shops[0];
  return (
    <div className="rv-plein flex flex-wrap items-center gap-x-4 gap-y-2 bg-ciel px-(--gouttiere) py-3">
      <span>
        Les articles de cette séance iront dans la boutique de <b>{current.name}</b> (n° {current.prefix}-…).
      </span>
      <span>Les photos sont à quelqu’un d’autre ?</span>
      {shops
        .filter((s) => !s.active)
        .map((s) => (
          <form key={s.id} action={switchShop}>
            <input type="hidden" name="shop" value={s.id} />
            <input type="hidden" name="back" value="/importer" />
            <button type="submit" className="rv-lien">
              Importer pour {s.name}
            </button>
          </form>
        ))}
      <span className="w-full text-sm">
        Séance mélangée ? Importez tout ici, puis sur chaque fiche « pas la bonne boutique ? » envoie l’article chez la bonne personne en un clic.
      </span>
    </div>
  );
}
