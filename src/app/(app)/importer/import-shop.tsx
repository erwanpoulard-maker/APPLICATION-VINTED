import { listShops } from "@/lib/data/shops";
import { switchShop } from "@/app/(app)/boutiques/actions";

/** Avant de poser les photos : dans quelle boutique iront les articles, et un clic pour en changer. */
export async function ImportShop() {
  const { shops } = await listShops();
  if (shops.length < 2) return null;
  const current = shops.find((s) => s.active) ?? shops[0];
  return (
    <div className="rv-plein flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-(--gouttiere) py-3">
      <span>
        Ces articles iront dans la boutique <b>{current.name}</b>.
      </span>
      {shops
        .filter((s) => !s.active)
        .map((s) => (
          <form key={s.id} action={switchShop}>
            <input type="hidden" name="shop" value={s.id} />
            <input type="hidden" name="back" value="/importer" />
            <button type="submit" className="rv-lien">
              Importer plutôt pour {s.name}
            </button>
          </form>
        ))}
      <span className="text-sm text-subtle max-md:hidden">Séance mélangée ? Importez tout ici, la boutique se change ensuite sur la fiche de l’article.</span>
    </div>
  );
}
